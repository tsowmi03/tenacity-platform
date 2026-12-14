import {
  analyticsDistinctId,
  currentPage,
  sectionName,
  track,
  trackBeacon,
} from "@lib/analytics";
import { db } from "@lib/firebaseConfig";
import { normaliseReferralCode } from "@lib/referralCodes";
import {
  isReferralSourceCode,
  REFERRAL_SOURCE_OPTIONS,
  referralSourceOption,
  type ReferralSourceCode,
} from "@lib/referralSources";
import { sendClassTimeRequest, sendEmailForm } from "@lib/utils/apiHelper";
import {
  classSlotLimits,
  classSuitsStudent,
  hasValidClassSelection,
} from "@lib/registrationSlots";
import {
  classCourses,
  isYear11CourseCode,
  toggleYear11Course,
  YEAR_11,
  YEAR11_LESSON,
  year11CourseLabel,
  year11CourseSubject,
} from "@lib/year11Courses";
import { collection, getDocs } from "firebase/firestore";
import { useEffect } from "react";

export type DesignRuntimePage =
  | "home"
  | "programs"
  | "about"
  | "contact"
  | "register"
  | "suburb";

type DesignRuntimeProps = {
  page: DesignRuntimePage;
};

type TurnstileWidgetId = string;

type TurnstileRenderOptions = {
  sitekey: string;
  callback: (token: string) => void;
  "expired-callback": () => void;
  // Cloudflare passes its error code. Returning true tells the widget the
  // page has dealt with the failure.
  "error-callback": (errorCode?: string) => boolean | void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: TurnstileRenderOptions
      ) => TurnstileWidgetId;
      reset: (widgetId?: TurnstileWidgetId) => void;
    };
  }
}

type DesignClass = {
  id: string;
  type?: string;
  enrolledStudents?: unknown[];
  startTime?: string;
  endTime?: string;
  capacity?: number;
  day?: string;
  courses?: unknown;
  y11?: unknown;
  [key: string]: unknown;
};

type StudentData = {
  studentYear: string;
  studentSubjects: string[];
  classes: DesignClass[];
  studentFirstName: string;
  studentLastName: string;
  allergies: string;
  additionalInfo: string;
  permissionToLeave: boolean;
};

type FamilyData = {
  carerFirstName: string;
  carerLastName: string;
  carerEmail: string;
  carerPhone: string;
  emergencyContactFirstName: string;
  emergencyContactLastName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  referralSource: ReferralSourceCode | "";
  referralSourceDetail: string;
  // Code from a referral link (`/r/<code>`); the register API resolves it.
  referralCode: string;
  termsAccepted: boolean;
};

const emptyStudent = (): StudentData => ({
  studentYear: "",
  studentSubjects: [],
  classes: [],
  studentFirstName: "",
  studentLastName: "",
  allergies: "",
  additionalInfo: "",
  permissionToLeave: false,
});

const cloneStudent = (student: StudentData): StudentData => ({
  ...student,
  studentSubjects: [...student.studentSubjects],
  classes: [...student.classes],
});

const TOTAL_REG_STEPS = 7;
const REG_STEP_NAMES = [
  "year",
  "subject",
  "class_time",
  "student",
  "children",
  "carer",
  "final",
] as const;
const MAX_CHILDREN = 5;

const trimStringsDeep = <T,>(value: T): T => {
  if (typeof value === "string") return value.trim() as T;
  if (Array.isArray(value)) {
    return value.map((item) => trimStringsDeep(item)) as T;
  }
  if (value && typeof value === "object") {
    if (value instanceof Date) return value;
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) => [
        key,
        trimStringsDeep(val),
      ])
    ) as T;
  }
  return value;
};

const getEl = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T | null;

const fromDisplaySubject = (subject: string) =>
  subject === "Mathematics" ? "Maths" : subject;

const toDisplaySubject = (subject: string) =>
  subject === "Maths" ? "Mathematics" : subject;

const splitFullName = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] ?? "",
    lastName: parts.slice(1).join(" "),
  };
};

const formatClassTime = (time?: string) => {
  if (!time) return "";
  if (/am|pm/i.test(time)) return time;

  const [hoursRaw, minutesRaw = "00"] = time.split(":");
  const hours = Number.parseInt(hoursRaw, 10);
  if (Number.isNaN(hours)) return time;

  const minutes = Number.parseInt(minutesRaw, 10);
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHour = hours % 12 || 12;
  return `${displayHour}:${String(Number.isNaN(minutes) ? 0 : minutes).padStart(
    2,
    "0"
  )} ${suffix}`;
};

const dayOrder = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const classSortValue = (slot: DesignClass) => {
  const dayIndex = dayOrder.indexOf(String(slot.day ?? ""));
  return `${dayIndex === -1 ? 99 : dayIndex}-${slot.startTime ?? ""}`;
};

const classSpotsRemaining = (slot: DesignClass) => {
  if (
    typeof slot.capacity !== "number" ||
    !Number.isFinite(slot.capacity) ||
    slot.capacity <= 0
  ) {
    return null;
  }

  const enrolled = Array.isArray(slot.enrolledStudents)
    ? slot.enrolledStudents.length
    : 0;
  return Math.max(0, Math.floor(slot.capacity) - enrolled);
};

const setupDesignInteractions = (page: DesignRuntimePage) => {
  const cleanups: Array<() => void> = [];
  const addListener = (
    target: EventTarget | null,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions
  ) => {
    if (!target) return;
    target.addEventListener(type, listener, options);
    cleanups.push(() => target.removeEventListener(type, listener, options));
  };

  const nav = getEl<HTMLElement>("nav");
  const forceSolid = Boolean(nav?.hasAttribute("data-solid"));
  const setNavState = () => {
    if (!nav) return;
    if (forceSolid || window.scrollY > 40) nav.classList.add("solid");
    else nav.classList.remove("solid");
  };
  addListener(window, "scroll", setNavState as EventListener, {
    passive: true,
  });
  setNavState();

  const menu = getEl<HTMLElement>("mobileMenu");
  const openBtn = getEl<HTMLButtonElement>("hamburger");
  const closeBtn = getEl<HTMLButtonElement>("mmClose");
  const pageName = currentPage();
  const openMenu = () => {
    menu?.classList.add("open");
    document.body.style.overflow = "hidden";
    track("mobile_menu_opened", { page: pageName });
  };
  const closeMenu = (method: "close_button" | "link") => {
    menu?.classList.remove("open");
    document.body.style.overflow = "";
    track("mobile_menu_closed", { page: pageName, method });
  };
  addListener(openBtn, "click", openMenu as EventListener);
  addListener(closeBtn, "click", () => closeMenu("close_button"));
  menu
    ?.querySelectorAll<HTMLAnchorElement>("a")
    .forEach((link) => addListener(link, "click", () => closeMenu("link")));

  const heroGo = getEl<HTMLAnchorElement>("hero-go");
  addListener(heroGo, "click", () => {
    const year = getEl<HTMLSelectElement>("hero-year")?.value;
    const subject = getEl<HTMLSelectElement>("hero-subject")?.value;
    trackBeacon("hero_finder_submitted", {
      year: year || null,
      subject: subject || null,
      destination: "register",
    });
    const prefill: Record<string, string> = {};
    if (year) prefill.year = year;
    if (subject) prefill.subject = subject;
    if (Object.keys(prefill).length) {
      window.localStorage.setItem("tenacity_prefill", JSON.stringify(prefill));
    }
  });

  const faqItems = Array.from(
    document.querySelectorAll<HTMLElement>("#faqList .faq-item")
  );
  const closeFaqItem = (item: HTMLElement) => {
    item.classList.remove("open");
    const answer = item.querySelector<HTMLElement>(".faq-a");
    if (answer) answer.style.maxHeight = "";
  };
  const openFaqItem = (item: HTMLElement) => {
    item.classList.add("open");
    const answer = item.querySelector<HTMLElement>(".faq-a");
    if (answer) answer.style.maxHeight = `${answer.scrollHeight}px`;
  };
  faqItems.forEach((item, position) => {
    const question = item.querySelector<HTMLButtonElement>(".faq-q");
    addListener(question, "click", () => {
      const isOpen = item.classList.contains("open");
      faqItems.forEach(closeFaqItem);
      if (!isOpen) {
        openFaqItem(item);
        track("faq_opened", {
          question: (question?.textContent ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 120),
          position: position + 1,
          page: pageName,
        });
      }
    });
  });
  if (faqItems.length) openFaqItem(faqItems[0]);

  const reviewTrack = getEl<HTMLElement>("revTrack");
  const navWrap = getEl<HTMLElement>("revNav");
  let resizeTimer: number | null = null;
  if (reviewTrack && navWrap) {
    const cards = Array.from(reviewTrack.children) as HTMLElement[];
    const prevArrow = getEl<HTMLButtonElement>("revPrev");
    const nextArrow = getEl<HTMLButtonElement>("revNext");
    let index = 0;
    let pages = 0;

    const perView = () => {
      if (window.innerWidth <= 760) return 1;
      if (window.innerWidth <= 1000) return 2;
      return 3;
    };

    const go = (nextIndex: number) => {
      pages = Math.max(1, cards.length - perView() + 1);
      index = Math.max(0, Math.min(nextIndex, pages - 1));
      const card = cards[0];
      const step = card ? card.getBoundingClientRect().width + 24 : 0;
      reviewTrack.style.transform = `translateX(${-index * step}px)`;
      Array.from(navWrap.children).forEach((dot, dotIndex) => {
        dot.classList.toggle("active", dotIndex === index);
      });
    };

    const buildDots = () => {
      navWrap.innerHTML = "";
      pages = Math.max(1, cards.length - perView() + 1);
      for (let i = 0; i < pages; i += 1) {
        const dot = document.createElement("button");
        dot.className = `rev-dot${i === 0 ? " active" : ""}`;
        dot.setAttribute("aria-label", `Go to review ${i + 1}`);
        dot.addEventListener("click", () => {
          go(i);
          track("reviews_navigated", {
            method: "dot",
            direction: "jump",
            index: index + 1,
          });
        });
        navWrap.appendChild(dot);
      }
    };

    const rebuild = () => {
      buildDots();
      go(Math.min(index, pages - 1));
    };

    buildDots();
    go(0);
    const navigated = (
      method: "arrow" | "swipe",
      direction: "next" | "previous"
    ) => track("reviews_navigated", { method, direction, index: index + 1 });
    addListener(prevArrow, "click", () => {
      go(index <= 0 ? pages - 1 : index - 1);
      navigated("arrow", "previous");
    });
    addListener(nextArrow, "click", () => {
      go(index + 1 >= pages ? 0 : index + 1);
      navigated("arrow", "next");
    });
    addListener(window, "resize", () => {
      if (resizeTimer) window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(rebuild, 200);
    });

    let startX = 0;
    let startY = 0;
    let swiping = false;
    addListener(
      reviewTrack,
      "touchstart",
      ((event: TouchEvent) => {
        startX = event.touches[0]?.clientX ?? 0;
        startY = event.touches[0]?.clientY ?? 0;
        swiping = true;
      }) as EventListener,
      { passive: true }
    );
    addListener(
      reviewTrack,
      "touchend",
      ((event: TouchEvent) => {
        if (!swiping) return;
        swiping = false;
        const touch = event.changedTouches[0];
        if (!touch) return;
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
          if (dx < 0) {
            go(index + 1 >= pages ? 0 : index + 1);
            navigated("swipe", "next");
          } else {
            go(index <= 0 ? pages - 1 : index - 1);
            navigated("swipe", "previous");
          }
        }
      }) as EventListener,
      { passive: true }
    );
  }

  const form = getEl<HTMLFormElement>("enquireForm");
  if (form) {
    const clearFormError = () => {
      form.querySelector<HTMLElement>(".form-error")?.remove();
    };
    const showFormError = (message: string) => {
      clearFormError();
      const error = document.createElement("p");
      error.className = "form-error";
      error.textContent = message;
      error.style.color = "#b42318";
      error.style.fontWeight = "600";
      error.style.marginTop = "14px";
      form.appendChild(error);
    };

    // Human check. A token is single use, so it is reset after every send
    // attempt that fails.
    let enquiryToken = "";
    let enquiryWidgetId: TurnstileWidgetId | null = null;
    let enquiryRetry: number | null = null;
    const markEnquiryTurnstileErr = (on: boolean) => {
      getEl<HTMLElement>("enquiryTurnstile")?.classList.toggle("err", on);
    };
    const resetEnquiryTurnstile = () => {
      enquiryToken = "";
      if (enquiryWidgetId && window.turnstile) {
        window.turnstile.reset(enquiryWidgetId);
      }
    };
    const renderEnquiryTurnstile = () => {
      const container = getEl<HTMLElement>("enquiryTurnstileWidget");
      const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
      if (!container || enquiryWidgetId) return;

      if (!siteKey) {
        track("enquiry_turnstile_result", { outcome: "not_configured" });
        markEnquiryTurnstileErr(true);
        const error = getEl<HTMLElement>("enquiryTurnstileError");
        if (error) error.textContent = "Verification is not configured.";
        return;
      }

      if (!window.turnstile) {
        enquiryRetry = window.setTimeout(() => {
          enquiryRetry = null;
          renderEnquiryTurnstile();
        }, 250);
        return;
      }

      enquiryWidgetId = window.turnstile.render(container, {
        sitekey: siteKey,
        callback: (token) => {
          enquiryToken = token;
          markEnquiryTurnstileErr(false);
          track("enquiry_turnstile_result", { outcome: "success" });
        },
        "expired-callback": () => {
          enquiryToken = "";
          track("enquiry_turnstile_result", { outcome: "expired" });
        },
        "error-callback": () => {
          enquiryToken = "";
          markEnquiryTurnstileErr(true);
          track("enquiry_turnstile_result", { outcome: "error" });
        },
      });
    };
    renderEnquiryTurnstile();
    cleanups.push(() => {
      if (enquiryRetry) window.clearTimeout(enquiryRetry);
    });

    const submit = async (event: Event) => {
      event.preventDefault();
      clearFormError();

      const required = ["f-name", "f-phone", "f-email"];
      const missing: string[] = [];
      required.forEach((id) => {
        const input = getEl<HTMLInputElement>(id);
        if (!input?.value.trim()) {
          if (input) input.style.borderColor = "#e0573a";
          missing.push(id);
        } else {
          input.style.borderColor = "";
        }
      });

      const email = getEl<HTMLInputElement>("f-email");
      if (
        email?.value &&
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.value)
      ) {
        email.style.borderColor = "#e0573a";
        missing.push("f-email_invalid");
      }
      if (!enquiryToken) {
        markEnquiryTurnstileErr(true);
        missing.push("turnstile");
      }
      if (missing.length) {
        track("enquiry_form_blocked", { missing_fields: missing });
        return;
      }

      const button = form.querySelector<HTMLButtonElement>(
        'button[type="submit"]'
      );
      const buttonHtml = button?.innerHTML;
      if (button) {
        button.disabled = true;
        button.textContent = "Sending...";
      }

      const year = getEl<HTMLSelectElement>("f-year")?.value;
      const subject = getEl<HTMLSelectElement>("f-subject")?.value;
      const message = getEl<HTMLTextAreaElement>("f-msg")?.value.trim() ?? "";
      const details = [year, subject].filter(Boolean).join(" ");
      track("enquiry_form_submitted", {
        year: year || null,
        subject: subject || null,
        has_message: Boolean(message),
      });

      try {
        await sendEmailForm({
          name: getEl<HTMLInputElement>("f-name")?.value.trim() ?? "",
          phoneNumber: getEl<HTMLInputElement>("f-phone")?.value.trim() ?? "",
          email: email?.value.trim() ?? "",
          reason: details
            ? `Enquiry Request for ${details}`
            : "Enquiry Request",
          additionalInfo: message,
          website: getEl<HTMLInputElement>("f-website")?.value ?? "",
          turnstileToken: enquiryToken,
        });
        form.style.display = "none";
        getEl<HTMLElement>("formSuccess")?.classList.add("show");
        track("enquiry_form_succeeded", {});
      } catch (error) {
        console.error("Failed to send enquiry:", error);
        track("enquiry_form_failed", {
          error: error instanceof Error ? error.message.slice(0, 200) : "unknown",
        });
        const verificationFailed =
          (error as { response?: { status?: number } })?.response?.status ===
          403;
        showFormError(
          verificationFailed
            ? "We couldn't verify you're human. Please complete the check again and resend."
            : "Failed to send your message. Please try again later."
        );
        resetEnquiryTurnstile();
        if (button) {
          button.disabled = false;
          button.innerHTML = buttonHtml ?? "Send enquiry";
        }
      }
    };

    addListener(form, "submit", submit as EventListener);
    // What a family types here never reaches analytics.
    form.classList.add("ph-no-capture");
    let enquiryStarted = false;
    addListener(form, "focusin", () => {
      if (enquiryStarted) return;
      enquiryStarted = true;
      track("enquiry_form_started", { page: pageName });
    });
    form.querySelectorAll<HTMLInputElement>("input").forEach((input) => {
      addListener(input, "input", () => {
        input.style.borderColor = "";
        clearFormError();
      });
    });
  }

  const revealEls = Array.from(document.querySelectorAll<HTMLElement>(".reveal"));
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    revealEls.forEach((el) => observer.observe(el));
    cleanups.push(() => observer.disconnect());
  } else {
    revealEls.forEach((el) => el.classList.add("in"));
  }

  // Once per page view: which parts of the page families actually reach.
  const sections = Array.from(document.querySelectorAll<HTMLElement>("section"));
  if ("IntersectionObserver" in window && sections.length) {
    const seen = new Set<string>();
    const sectionObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          sectionObserver.unobserve(entry.target);
          const section = sectionName(entry.target);
          if (seen.has(section)) return;
          seen.add(section);
          track("section_viewed", { section, page: pageName });
        });
      },
      // Viewed once it reaches the upper 60% of the screen, however tall.
      { threshold: 0, rootMargin: "0px 0px -40% 0px" }
    );
    sections.forEach((section) => sectionObserver.observe(section));
    cleanups.push(() => sectionObserver.disconnect());
  }

  const slides = Array.from(
    document.querySelectorAll<HTMLElement>(".hero-bg .hero-slide")
  );
  let heroTimer: number | null = null;
  if (slides.length > 1) {
    let currentSlide = slides.findIndex((slide) =>
      slide.classList.contains("is-active")
    );
    if (currentSlide < 0) currentSlide = 0;
    heroTimer = window.setInterval(() => {
      slides[currentSlide]?.classList.remove("is-active");
      currentSlide = (currentSlide + 1) % slides.length;
      slides[currentSlide]?.classList.add("is-active");
    }, 5500);
  }

  document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((link) => {
    addListener(link, "click", (event) => {
      const id = link.getAttribute("href");
      if (!id || id.length < 2) return;
      const target = document.querySelector<HTMLElement>(id);
      if (!target) return;
      event.preventDefault();
      const y = target.getBoundingClientRect().top + window.scrollY - 70;
      window.scrollTo({ top: y, behavior: "smooth" });
    });
  });

  if (page === "register") {
    cleanups.push(setupRegistrationRuntime());
  }

  return () => {
    cleanups.forEach((cleanup) => cleanup());
    document.body.style.overflow = "";
    if (resizeTimer) window.clearTimeout(resizeTimer);
    if (heroTimer) window.clearInterval(heroTimer);
  };
};

const setupRegistrationRuntime = () => {
  const cleanups: Array<() => void> = [];
  const addListener = (
    target: EventTarget | null,
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions
  ) => {
    if (!target) return;
    target.addEventListener(type, listener, options);
    cleanups.push(() => target.removeEventListener(type, listener, options));
  };

  const steps = Array.from(document.querySelectorAll<HTMLElement>(".reg-step"));
  const stepItems = Array.from(document.querySelectorAll<HTMLElement>("#regSteps .rs"));
  const barFill = getEl<HTMLElement>("regBarFill");
  const backBtn = getEl<HTMLButtonElement>("regBack");
  const nextBtn = getEl<HTMLButtonElement>("regNext");
  const slotList = getEl<HTMLElement>("slotList");

  if (!steps.length || !barFill || !backBtn || !nextBtn || !slotList) {
    return () => undefined;
  }

  const family: FamilyData = {
    carerFirstName: "",
    carerLastName: "",
    carerEmail: "",
    carerPhone: "",
    emergencyContactFirstName: "",
    emergencyContactLastName: "",
    emergencyContactPhone: "",
    emergencyContactRelation: "",
    referralSource: "",
    referralSourceDetail: "",
    referralCode: "",
    termsAccepted: false,
  };

  const students: StudentData[] = [];
  let draft: StudentData = emptyStudent();
  let editingIndex: number | null = null;

  let step = 1;
  let classSlots: DesignClass[] = [];
  let isSubmitting = false;
  let turnstileToken = "";
  let turnstileWidgetId: TurnstileWidgetId | null = null;
  let turnstileRetry: number | null = null;
  // WEB-6. A parent whose check fails gets a way forward instead of a dead
  // end: a Try again button and the phone number, with the form kept as is.
  let turnstileScriptWait: number | null = null;
  let turnstileFailures = 0;
  // Set when the server turned a token down. The widget usually passes again
  // by itself straight after, and the panel must outlast that, or the parent
  // is left on the last step with no word on what happened.
  let turnstileServerRejected = false;
  const TURNSTILE_SCRIPT_WAIT_MS = 8000;
  // The widget retries by itself, so a device that can never pass would send
  // a failure every few seconds. Enough are kept to see the pattern.
  const TURNSTILE_FAILURES_RECORDED = 10;

  // Analytics (WEB-8). Steps are reported 1-7 with names; child_index is the
  // 1-based child being added or edited.
  const pageOpenedAt = Date.now();
  let stepEnteredAt = pageOpenedAt;
  let viewedStep: number | null = null;
  let started = false;
  let submitted = false;
  let abandonReported = false;
  let entry: "direct" | "hero_prefill" | "query_prefill" | "referral_link" =
    "direct";
  let prefilledYear: string | null = null;
  let prefilledSubjects: string[] = [];
  const noSlotsReported = new Set<string>();

  const stepName = (value: number) => REG_STEP_NAMES[value - 1];
  const stepProps = () => ({
    step,
    step_name: stepName(step),
    child_index: (editingIndex ?? students.length) + 1,
    child_count: students.length,
    is_editing: editingIndex !== null,
  });
  const markStarted = () => {
    if (started) return;
    started = true;
    track("registration_started", {
      entry,
      prefilled_year: prefilledYear,
      prefilled_subjects: prefilledSubjects,
    });
  };
  const reportAbandoned = () => {
    if (!started || submitted || isSubmitting || abandonReported) return;
    abandonReported = true;
    trackBeacon("registration_abandoned", {
      last_step: step,
      last_step_name: stepName(step),
      child_count: students.length,
      time_on_page_ms: Date.now() - pageOpenedAt,
    });
  };

  // Elements that show family names never reach autocapture.
  ["childList", "childChip", "childExtras", "summaryList", "doneMsg", "regDone"]
    .map((id) => getEl<HTMLElement>(id))
    .forEach((element) => element?.classList.add("ph-no-capture"));

  const markErr = (id: string, on: boolean) => {
    const input = getEl<HTMLElement>(id);
    const field = input?.closest(".reg-field") ?? input?.closest(".reg-check");
    field?.classList.toggle("err", on);
  };

  const markTurnstileErr = (on: boolean) => {
    getEl<HTMLElement>("turnstileCheck")?.classList.toggle("err", on);
  };

  const warn = () => {
    nextBtn.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(-6px)" },
        { transform: "translateX(6px)" },
        { transform: "translateX(0)" },
      ],
      { duration: 260 }
    );
  };

  const stageOf = (year: string) => {
    const yearNumber = Number.parseInt(year.replace("Year ", ""), 10);
    return yearNumber <= 6 ? "Primary" : yearNumber >= 11 ? "Senior" : "High School";
  };
  const isYear11 = () => draft.studentYear === YEAR_11;
  // "Maths Advanced & English Standard" for Year 11, "Maths & English" otherwise.
  const subjectsText = (student: StudentData) =>
    student.studentSubjects
      .map((subject) =>
        isYear11CourseCode(subject) ? year11CourseLabel(subject) : toDisplaySubject(subject)
      )
      .join(" & ");
  // What a slot is for: "Year 11 · Maths Standard & Advanced", or "High School · Year 8".
  const slotFor = (slot: DesignClass) => {
    if (!isYear11()) return `${stageOf(draft.studentYear)} · ${draft.studentYear}`;
    const codes = classCourses(slot);
    const subjects = Array.from(new Set(codes.map((code) => year11CourseLabel(code).split(" ")[0])));
    const levels = codes.map((code) => year11CourseLabel(code).split(" ").slice(1).join(" "));
    return subjects.length === 1
      ? `Year 11 · ${subjects[0]} ${levels.join(" & ")}`
      : `Year 11 · ${codes.map(year11CourseLabel).join(" & ")}`;
  };

  const slotLimits = () =>
    classSlotLimits(draft.studentYear, draft.studentSubjects);

  const selectedClassIds = () => new Set(draft.classes.map((slot) => slot.id));

  const isSelected = (slot: DesignClass) => selectedClassIds().has(slot.id);

  // Spots already claimed by other children in this registration.
  const siblingClassCount = (slotId: string) =>
    students.reduce((count, student, index) => {
      if (index === editingIndex) return count;
      return (
        count + student.classes.filter((slot) => slot.id === slotId).length
      );
    }, 0);

  const adjustedSpotsRemaining = (slot: DesignClass) => {
    const remaining = classSpotsRemaining(slot);
    if (remaining === null) return null;
    return Math.max(0, remaining - siblingClassCount(slot.id));
  };

  const matchingSlots = () =>
    classSlots
      .filter((slot) => {
        if (!classSuitsStudent(draft.studentYear, draft.studentSubjects, slot)) return false;
        const remaining = adjustedSpotsRemaining(slot);
        return remaining === null || remaining > 0 || isSelected(slot);
      })
      .sort((a, b) => classSortValue(a).localeCompare(classSortValue(b)));

  const buildSlots = () => {
    slotList.innerHTML = "";
    const title = getEl<HTMLElement>("slotRequirementTitle");
    const hint = getEl<HTMLElement>("slotHint");
    const status = getEl<HTMLElement>("slotSelectionStatus");
    const { min, max } = slotLimits();
    const selectedCount = selectedClassIds().size;
    const canContinue = hasValidClassSelection(
      draft.studentYear,
      draft.studentSubjects,
      draft.classes
    );
    const slotSub = getEl<HTMLElement>("slotSub");
    if (slotSub) {
      slotSub.textContent = isYear11()
        ? `Weekly ${YEAR11_LESSON.hours}-hour classes. Choose the class times that suit your family.`
        : "Weekly one-hour sessions. Choose the class times that suit your family.";
    }
    if (title) {
      title.textContent =
        min !== max
          ? "Choose 1 or 2 class times"
          : max > 1
            ? isYear11()
              ? `Choose ${max} class times — one per subject`
              : `Choose ${max} class times — one hour per subject`
            : "Choose 1 class time";
    }
    if (hint) {
      hint.textContent = isYear11()
        ? max > 1
          ? "Maths and English are separate two-hour classes. Choose one class for each subject to continue."
          : "Select the weekly two-hour class for this course."
        : min !== max
          ? "Primary students can study Maths and English together in one hour. Choose one weekly class time for both subjects, or two class times if you prefer."
          : max > 1
            ? "High school students study Maths and English in separate one-hour sessions. Choose two different weekly class times to continue."
            : "Select your preferred weekly one-hour class time.";
    }
    if (status) {
      const remaining = Math.max(0, min - selectedCount);
      const selectedLabel = selectedCount === 1 ? "class time" : "class times";
      const requiredLabel = min === 1 ? "class time" : "class times";
      const remainingLabel = remaining === 1 ? "class time" : "class times";
      const optionalSecond =
        min !== max && selectedCount === 1 ? ", or select a second class time" : "";
      status.textContent = canContinue
        ? `${selectedCount} ${selectedLabel} selected. You can continue${optionalSecond}.`
        : `${selectedCount} of ${min} ${requiredLabel} selected. Select ${remaining} more ${remainingLabel} to continue.`;
    }
    // Continue stays pressable here: pressed too early, it says what is still
    // needed instead of doing nothing (WEB-19).
    nextBtn.disabled = isSubmitting;
    nextBtn.setAttribute("aria-disabled", String(!canContinue));
    if (canContinue) status?.classList.remove("err");

    if (!classSlots.length) {
      const empty = document.createElement("p");
      empty.className = "slot-hint";
      empty.textContent = "Loading class times...";
      slotList.appendChild(empty);
      return;
    }

    const slots = matchingSlots();
    if (!slots.length) {
      const key = `${draft.studentYear}|${draft.studentSubjects.join(",")}`;
      if (!noSlotsReported.has(key)) {
        noSlotsReported.add(key);
        track("registration_no_slots_available", {
          year: draft.studentYear,
          subjects: [...draft.studentSubjects],
        });
      }
      const empty = document.createElement("div");
      empty.className = "slot";
      empty.innerHTML = `<span class="slot-day">Full</span><span class="slot-meta"><span class="slot-time">No available times</span><br><span class="slot-sub">${
        isYear11() ? `Year 11 · ${subjectsText(draft)}` : `${stageOf(draft.studentYear)} · ${draft.studentYear}`
      }</span></span><span class="slot-tag neutral">Ask us</span>`;
      slotList.appendChild(empty);
      // Nothing to pick, so offer the call-back form without being asked.
      openTimeRequest();
      return;
    }

    slots.forEach((slot) => {
      const button = document.createElement("button");
      const selected = isSelected(slot);
      const selectionFull = draft.classes.length >= max;
      button.type = "button";
      button.className = `slot${selected ? " selected" : ""}`;
      button.setAttribute("aria-pressed", String(selected));
      button.disabled = selectionFull && !selected && !isYear11();
      button.dataset.id = slot.id;
      const remaining = adjustedSpotsRemaining(slot);
      const availabilityClass =
        remaining === null
          ? "neutral"
          : remaining === 1
            ? "critical"
            : remaining === 2
              ? "limited"
              : "available";
      const availabilityLabel =
        remaining === null
          ? "Contact us"
          : `${remaining} ${remaining === 1 ? "spot" : "spots"}`;
      button.innerHTML =
        `<span class="slot-day">${slot.day ?? "Class"}</span>` +
        `<span class="slot-meta"><span class="slot-time">${formatClassTime(
          slot.startTime
        )} - ${formatClassTime(slot.endTime)}</span>` +
        `<br><span class="slot-sub">${slotFor(slot)}</span></span>` +
        `<span class="slot-tag ${availabilityClass}">${availabilityLabel}</span>` +
        '<span class="slot-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg></span>';
      button.addEventListener("click", () => {
        const wasSelected = isSelected(slot);
        if (wasSelected) {
          draft.classes = draft.classes.filter(
            (selected) => selected.id !== slot.id
          );
        } else if (isYear11()) {
          // One class per course: a class for a course already covered replaces it.
          const covers = classCourses(slot).filter((code) => draft.studentSubjects.includes(code));
          draft.classes = draft.classes.filter(
            (chosen) => !classCourses(chosen).some((code) => covers.includes(code))
          );
          if (draft.classes.length < slotLimits().max) draft.classes.push(slot);
        } else if (draft.classes.length < slotLimits().max) {
          draft.classes.push(slot);
        }
        track("registration_class_slot_toggled", {
          day: slot.day ?? null,
          start_time: slot.startTime ?? null,
          selected: !wasSelected,
          spots_remaining: remaining,
          availability:
            availabilityClass === "neutral" ? "unknown" : availabilityClass,
          required_count: slotLimits().min,
        });
        buildSlots();
      });
      slotList.appendChild(button);
    });
  };

  // Continue was pressed without enough class times: say exactly what to do,
  // where the family is looking.
  const explainClassTimes = () => {
    const status = getEl<HTMLElement>("slotSelectionStatus");
    if (!status) return;
    const { min } = slotLimits();
    const remaining = Math.max(1, min - selectedClassIds().size);
    const hasSlots = matchingSlots().length > 0;
    status.textContent = hasSlots
      ? `Tap ${remaining === 1 ? "a class time" : `${remaining} class times`} above to select ${
          remaining === 1 ? "it" : "them"
        }, then press Continue. If none suit, choose "None of these times suit?" below and we'll call you.`
      : 'There are no class times left for this year and subject. Choose "None of these times suit?" below and we\'ll call you.';
    status.classList.add("err");
    status.scrollIntoView?.({ behavior: "smooth", block: "center" });
  };

  // "None of these times suit" (WEB-19): the family leaves the days that
  // would work and a contact, saved as a lead for the admin portal.
  let timeRequestToken = "";
  let timeRequestWidgetId: TurnstileWidgetId | null = null;
  let timeRequestSending = false;
  const timeRequestPanel = getEl<HTMLElement>("timeRequestPanel");
  const timeRequestToggle = getEl<HTMLButtonElement>("timeRequestToggle");
  // What a family types here never reaches analytics.
  getEl<HTMLElement>("timeRequest")?.classList.add("ph-no-capture");

  const renderTimeRequestTurnstile = () => {
    const container = getEl<HTMLElement>("timeRequestTurnstileWidget");
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    const box = getEl<HTMLElement>("timeRequestTurnstile");
    if (!container || timeRequestWidgetId) return;
    if (!siteKey) {
      box?.classList.add("err");
      const error = getEl<HTMLElement>("timeRequestTurnstileError");
      if (error) error.textContent = "Verification is unavailable. Please call us instead.";
      return;
    }
    if (!window.turnstile) {
      window.setTimeout(renderTimeRequestTurnstile, 300);
      return;
    }
    timeRequestWidgetId = window.turnstile.render(container, {
      sitekey: siteKey,
      callback: (token: string) => {
        timeRequestToken = token;
        box?.classList.remove("err");
      },
      "expired-callback": () => {
        timeRequestToken = "";
      },
      "error-callback": () => {
        timeRequestToken = "";
        box?.classList.add("err");
      },
    });
  };

  const openTimeRequest = () => {
    if (!timeRequestPanel || !timeRequestPanel.hidden) return;
    // Already sent: the thank-you stays in its place.
    if (timeRequestToggle?.hidden) return;
    timeRequestPanel.hidden = false;
    timeRequestToggle?.setAttribute("aria-expanded", "true");
    renderTimeRequestTurnstile();
    track("registration_time_request_opened", {
      year: draft.studentYear,
      subjects: [...draft.studentSubjects],
      had_slots: matchingSlots().length > 0,
    });
  };

  addListener(timeRequestToggle, "click", () => {
    markStarted();
    if (timeRequestPanel && !timeRequestPanel.hidden) {
      timeRequestPanel.hidden = true;
      timeRequestToggle?.setAttribute("aria-expanded", "false");
      return;
    }
    openTimeRequest();
    timeRequestPanel?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  });

  addListener(getEl<HTMLButtonElement>("timeRequestSend"), "click", async () => {
    if (timeRequestSending) return;
    const button = getEl<HTMLButtonElement>("timeRequestSend");
    const errorEl = getEl<HTMLElement>("timeRequestError");
    const daysEl = getEl<HTMLElement>("timeRequestDays");
    const value = (id: string) =>
      getEl<HTMLInputElement>(id)?.value.trim() ?? "";
    const days = Array.from(
      daysEl?.querySelectorAll<HTMLInputElement>("input:checked") ?? []
    ).map((input) => input.value);
    const name = value("timeRequestName");
    const phone = value("timeRequestPhone");
    const email = value("timeRequestEmail");
    const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email);

    daysEl?.classList.toggle("err", days.length === 0);
    markErr("timeRequestName", !name);
    markErr("timeRequestPhone", !phone);
    markErr("timeRequestEmail", !emailOk);
    getEl<HTMLElement>("timeRequestTurnstile")?.classList.toggle(
      "err",
      !timeRequestToken
    );
    const missing = missingOf([
      ["days", days.length > 0],
      ["name", Boolean(name)],
      ["phone", Boolean(phone)],
      ["email", emailOk],
      ["turnstile", Boolean(timeRequestToken)],
    ]);
    if (errorEl) {
      errorEl.hidden = missing.length === 0;
      errorEl.textContent = missing.length
        ? "Please choose at least one day and fill in your name, phone and email."
        : "";
    }
    if (missing.length) {
      track("registration_time_request_blocked", { missing_fields: missing });
      return;
    }

    timeRequestSending = true;
    if (button) {
      button.disabled = true;
      button.textContent = "Sending...";
    }
    track("registration_time_request_submitted", {
      year: draft.studentYear,
      subjects: [...draft.studentSubjects],
      days,
    });
    try {
      await sendClassTimeRequest({
        name,
        phone,
        email,
        studentYear: draft.studentYear,
        // A Year 11 course ("advmath11") is sent as its subject.
        subjects: Array.from(
          new Set(draft.studentSubjects.map((subject) => year11CourseSubject(subject) ?? subject))
        ),
        preferredDays: days,
        preferredTimes: value("timeRequestTimes"),
        website: getEl<HTMLInputElement>("timeRequestWebsite")?.value ?? "",
        turnstileToken: timeRequestToken,
      });
      // The family has done what they came to do, so leaving now is not an
      // abandoned registration.
      abandonReported = true;
      if (timeRequestPanel) timeRequestPanel.hidden = true;
      if (timeRequestToggle) timeRequestToggle.hidden = true;
      const done = getEl<HTMLElement>("timeRequestDone");
      if (done) done.hidden = false;
      track("registration_time_request_succeeded", {});
    } catch (error) {
      console.error("Failed to send class time request:", error);
      const statusCode =
        (error as { response?: { status?: number } })?.response?.status ?? null;
      track("registration_time_request_failed", { status_code: statusCode });
      if (errorEl) {
        errorEl.hidden = false;
        errorEl.textContent =
          statusCode === 403
            ? "We couldn't verify you're human. Please complete the check again and resend."
            : "We couldn't send that. Please try again, or call us on the number at the bottom of the page.";
      }
      timeRequestToken = "";
      if (timeRequestWidgetId && window.turnstile) {
        window.turnstile.reset(timeRequestWidgetId);
      }
      if (button) {
        button.disabled = false;
        button.textContent = "Ask for a call";
      }
    } finally {
      timeRequestSending = false;
    }
  });

  const studentName = (student: StudentData) =>
    `${student.studentFirstName} ${student.studentLastName}`.trim();

  const studentMeta = (student: StudentData) =>
    [
      student.studentYear,
      subjectsText(student),
      student.classes
        .map((slot) => `${slot.day ?? ""} ${formatClassTime(slot.startTime)}`)
        .join(" · "),
    ]
      .filter(Boolean)
      .join(" · ");

  const buildSummary = () => {
    const summary = getEl<HTMLElement>("summaryList");
    if (!summary) return;
    const referralOption = referralSourceOption(family.referralSource);
    const referralSummary = referralOption
      ? `${referralOption.label}${
          family.referralSourceDetail ? `: ${family.referralSourceDetail}` : ""
        }`
      : "Not selected";
    const rows = students
      .map((student, index): [string, string] => [
        studentName(student) || `Child ${index + 1}`,
        studentMeta(student),
      ])
      .concat([["Heard about us", referralSummary]]);
    summary.replaceChildren(
      ...rows.flatMap(([label, value]) => {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = value || "-";
        return [term, description];
      })
    );
  };

  const syncChoiceUi = () => {
    document
      .querySelectorAll<HTMLButtonElement>("#yearGrid .choice")
      .forEach((button) => {
        button.classList.toggle(
          "selected",
          Boolean(draft.studentYear) && button.dataset.val === draft.studentYear
        );
      });
    document
      .querySelectorAll<HTMLButtonElement>("#subjectGrid .choice")
      .forEach((button) => {
        button.classList.toggle(
          "selected",
          draft.studentSubjects.includes(
            fromDisplaySubject(button.dataset.val ?? "")
          )
        );
      });
    document
      .querySelectorAll<HTMLButtonElement>("#courseGrid .choice")
      .forEach((button) => {
        button.classList.toggle(
          "selected",
          draft.studentSubjects.includes(button.dataset.val ?? "")
        );
      });
    // Year 11 picks a course (subject and level); other years pick subjects.
    const senior = isYear11();
    getEl<HTMLElement>("subjectGrid")?.toggleAttribute("hidden", senior);
    getEl<HTMLElement>("courseGrid")?.toggleAttribute("hidden", !senior);
    getEl<HTMLElement>("courseNote")?.toggleAttribute("hidden", !senior);
    const subjectTitle = getEl<HTMLElement>("subjectTitle");
    if (subjectTitle) subjectTitle.textContent = senior ? "Which courses?" : "Which subjects?";
    const subjectSub = getEl<HTMLElement>("subjectSub");
    if (subjectSub) {
      subjectSub.textContent = senior
        ? "Choose Maths, English or both, at the level your child takes at school."
        : "Choose one or both - many students enrol in Maths and English.";
    }
  };

  const syncStudentInputs = () => {
    const firstName = getEl<HTMLInputElement>("studentFirstName");
    const lastName = getEl<HTMLInputElement>("studentLastName");
    if (firstName) firstName.value = draft.studentFirstName;
    if (lastName) lastName.value = draft.studentLastName;
    markErr("studentFirstName", false);
    markErr("studentLastName", false);
  };

  const updateChildChip = () => {
    const chip = getEl<HTMLElement>("childChip");
    if (!chip) return;
    const inChildSteps = step <= 4;
    const show =
      inChildSteps && (students.length > 0 || editingIndex !== null);
    chip.toggleAttribute("hidden", !show);
    if (!show) return;
    const childNumber = (editingIndex ?? students.length) + 1;
    chip.textContent = draft.studentFirstName
      ? `Child ${childNumber} · ${draft.studentFirstName}`
      : `Child ${childNumber}`;
  };

  const commitDraft = () => {
    const committed = cloneStudent(draft);
    if (editingIndex !== null) students[editingIndex] = committed;
    else students.push(committed);
    editingIndex = null;
  };

  const startChild = (index: number | null) => {
    editingIndex = index;
    draft = index === null ? emptyStudent() : cloneStudent(students[index]);
    step = 1;
    render();
  };

  const buildChildList = () => {
    const list = getEl<HTMLElement>("childList");
    if (!list) return;
    list.replaceChildren(
      ...students.map((student, index) => {
        const card = document.createElement("div");
        card.className = "child-card";

        const info = document.createElement("div");
        info.className = "cc-info";
        const name = document.createElement("div");
        name.className = "cc-name";
        name.textContent = studentName(student) || `Child ${index + 1}`;
        const meta = document.createElement("div");
        meta.className = "cc-meta";
        meta.textContent = studentMeta(student);
        info.append(name, meta);

        const actions = document.createElement("div");
        actions.className = "cc-actions";
        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "cc-btn";
        edit.textContent = "Edit";
        edit.addEventListener("click", () => startChild(index));
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "cc-btn danger";
        remove.textContent = "Remove";
        remove.addEventListener("click", () => {
          students.splice(index, 1);
          track("registration_child_removed", { child_count: students.length });
          if (!students.length) startChild(null);
          else buildChildList();
        });
        actions.append(edit, remove);

        card.append(info, actions);
        return card;
      })
    );

    const atLimit = students.length >= MAX_CHILDREN;
    getEl<HTMLButtonElement>("addChildBtn")?.toggleAttribute("hidden", atLimit);
    getEl<HTMLElement>("childLimitHint")?.toggleAttribute("hidden", !atLimit);
  };

  const buildChildExtras = () => {
    const container = getEl<HTMLElement>("childExtras");
    if (!container) return;
    container.replaceChildren(
      ...students.map((student, index) => {
        const block = document.createElement("div");
        block.className = "child-extra";

        if (students.length > 1) {
          const title = document.createElement("h3");
          title.className = "ce-title";
          title.textContent = `For ${
            studentName(student) || `child ${index + 1}`
          }`;
          block.appendChild(title);
        }

        const grid = document.createElement("div");
        grid.className = "reg-form-grid";

        const allergiesField = document.createElement("div");
        allergiesField.className = "reg-field full";
        const allergiesLabel = document.createElement("label");
        allergiesLabel.textContent = "Allergies / medical (optional)";
        const allergiesInput = document.createElement("input");
        allergiesInput.type = "text";
        allergiesInput.placeholder = "Anything we should know";
        allergiesInput.value = student.allergies;
        allergiesInput.addEventListener("input", () => {
          student.allergies = allergiesInput.value;
        });
        allergiesField.append(allergiesLabel, allergiesInput);

        const infoField = document.createElement("div");
        infoField.className = "reg-field full";
        const infoLabel = document.createElement("label");
        infoLabel.textContent = "Anything else? (optional)";
        const infoInput = document.createElement("textarea");
        infoInput.placeholder = "Goals, areas to focus on…";
        infoInput.value = student.additionalInfo;
        infoInput.addEventListener("input", () => {
          student.additionalInfo = infoInput.value;
        });
        infoField.append(infoLabel, infoInput);

        grid.append(allergiesField, infoField);

        const permission = document.createElement("label");
        permission.className = "reg-check";
        const permissionInput = document.createElement("input");
        permissionInput.type = "checkbox";
        permissionInput.checked = student.permissionToLeave;
        permissionInput.addEventListener("change", () => {
          student.permissionToLeave = permissionInput.checked;
        });
        const permissionText = document.createElement("span");
        permissionText.className = "rc-t";
        const emphasis = document.createElement("b");
        emphasis.textContent = "leave the centre unaccompanied";
        permissionText.append(
          `I give permission for ${
            student.studentFirstName || "my child"
          } to `,
          emphasis,
          " after their class ends."
        );
        permission.append(permissionInput, permissionText);

        block.append(grid, permission);
        return block;
      })
    );
  };

  const setupReferralSource = () => {
    const select = getEl<HTMLSelectElement>("referralSource");
    if (!select || select.options.length > 1) return;

    REFERRAL_SOURCE_OPTIONS.forEach((source) => {
      const option = document.createElement("option");
      option.value = source.code;
      option.textContent = source.label;
      select.appendChild(option);
    });
  };

  const updateReferralSource = () => {
    const select = getEl<HTMLSelectElement>("referralSource");
    const detailField = getEl<HTMLElement>("referralSourceDetailField");
    const detailInput = getEl<HTMLInputElement>("referralSourceDetail");
    const detailLabel = getEl<HTMLElement>("referralSourceDetailLabel");
    const selected = select?.value ?? "";
    const option = referralSourceOption(selected);
    const sourceChanged = selected !== family.referralSource;

    family.referralSource = isReferralSourceCode(selected) ? selected : "";
    detailField?.toggleAttribute("hidden", !option?.detailLabel);

    if (sourceChanged && detailInput) {
      detailInput.value = "";
      family.referralSourceDetail = "";
    }
    if (detailLabel && option?.detailLabel) {
      detailLabel.textContent = option.detailLabel;
    }
    if (detailInput) {
      detailInput.placeholder = option?.detailPlaceholder ?? "";
    }
    if (!option?.detailLabel && detailInput) {
      detailInput.value = "";
      family.referralSourceDetail = "";
    }

    select?.closest(".reg-field")?.classList.remove("err");
    buildSummary();
  };

  // Arriving from a referral link: keep the code for the register API, start
  // "How did you hear about us?" on Existing Tenacity family, and say what the
  // offer is. The parent can still pick another answer; the code is sent
  // either way, since the link is what made the referral.
  const applyReferralLink = () => {
    const code = normaliseReferralCode(
      new URLSearchParams(window.location.search).get("ref")
    );
    if (!code) return;
    family.referralCode = code;
    entry = "referral_link";
    track("referral_link_landed", { prefilled_source: "existing_family" });

    const select = getEl<HTMLSelectElement>("referralSource");
    if (select) {
      select.value = "existing_family";
      updateReferralSource();
    }
    const help = getEl<HTMLElement>("referralSourceHelp");
    if (help) {
      help.textContent =
        "You've been referred by a Tenacity family. Your first lesson is free.";
    }
  };

  const showTurnstileHelp = (on: boolean) => {
    getEl<HTMLElement>("turnstileCheck")?.classList.toggle("failed", on);
    getEl<HTMLElement>("turnstileHelp")?.toggleAttribute("hidden", !on);
  };

  const turnstileFailed = (errorCode: string) => {
    turnstileToken = "";
    showTurnstileHelp(true);
    turnstileFailures += 1;
    if (turnstileFailures <= TURNSTILE_FAILURES_RECORDED) {
      track("registration_turnstile_result", {
        outcome: "error",
        error_code: errorCode.slice(0, 60),
      });
    }
  };

  const resetTurnstile = () => {
    turnstileToken = "";
    markTurnstileErr(false);
    if (turnstileWidgetId && window.turnstile) {
      window.turnstile.reset(turnstileWidgetId);
    }
  };

  // Cloudflare's script, asked for again. A content blocker or a dropped
  // connection can stop the first copy loading, and nothing else retries it.
  const reloadTurnstileScript = () => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    document.head.appendChild(script);
  };

  const retryTurnstile = () => {
    track("registration_turnstile_retried", {
      widget_loaded: Boolean(turnstileWidgetId),
    });
    turnstileServerRejected = false;
    showTurnstileHelp(false);
    if (turnstileWidgetId && window.turnstile) {
      resetTurnstile();
      return;
    }
    markTurnstileErr(false);
    if (!window.turnstile) reloadTurnstileScript();
    renderTurnstile();
  };

  const renderTurnstile = () => {
    const container = getEl<HTMLElement>("turnstileWidget");
    const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

    if (!container || turnstileWidgetId) return;

    if (!siteKey) {
      track("registration_turnstile_result", { outcome: "not_configured" });
      markTurnstileErr(true);
      const error = getEl<HTMLElement>("turnstileError");
      if (error) error.textContent = "Verification is not configured.";
      return;
    }

    if (!window.turnstile) {
      if (!turnstileRetry) {
        turnstileRetry = window.setTimeout(() => {
          turnstileRetry = null;
          renderTurnstile();
        }, 250);
      }
      // Still waiting after a few seconds means the script is not coming:
      // say so, and keep polling in case it arrives late.
      if (!turnstileScriptWait) {
        turnstileScriptWait = window.setTimeout(() => {
          turnstileScriptWait = null;
          if (!window.turnstile) turnstileFailed("script_not_loaded");
        }, TURNSTILE_SCRIPT_WAIT_MS);
      }
      return;
    }

    if (turnstileScriptWait) {
      window.clearTimeout(turnstileScriptWait);
      turnstileScriptWait = null;
    }

    turnstileWidgetId = window.turnstile.render(container, {
      sitekey: siteKey,
      callback: (token) => {
        turnstileToken = token;
        markTurnstileErr(false);
        if (!turnstileServerRejected) showTurnstileHelp(false);
        track("registration_turnstile_result", { outcome: "success" });
      },
      "expired-callback": () => {
        turnstileToken = "";
        track("registration_turnstile_result", { outcome: "expired" });
      },
      "error-callback": (errorCode) => {
        turnstileFailed(errorCode ? String(errorCode) : "unknown");
        return true;
      },
    });
  };

  addListener(getEl<HTMLButtonElement>("turnstileRetryBtn"), "click", retryTurnstile);

  const applySameAsParent = () => {
    const sameAsParent = getEl<HTMLInputElement>("sameAsParent");
    const on = Boolean(sameAsParent?.checked);
    const emName = getEl<HTMLInputElement>("emName");
    const emPhone = getEl<HTMLInputElement>("emPhone");
    const emRelation = getEl<HTMLInputElement>("emRelation");

    if (on) {
      const fullName = `${getEl<HTMLInputElement>("carerFirstName")?.value.trim() ?? ""} ${
        getEl<HTMLInputElement>("carerLastName")?.value.trim() ?? ""
      }`.trim();
      if (emName) emName.value = fullName;
      if (emPhone) emPhone.value = getEl<HTMLInputElement>("carerPhone")?.value.trim() ?? "";
      if (emRelation) emRelation.value = "Parent / Carer";
    } else {
      if (emName) emName.value = "";
      if (emPhone) emPhone.value = "";
      if (emRelation) emRelation.value = "";
    }

    ["emName", "emPhone", "emRelation"].forEach((id) => {
      const input = getEl<HTMLInputElement>(id);
      if (!input) return;
      input.disabled = on;
      const field = input.closest(".reg-field");
      field?.classList.remove("err");
      field?.classList.toggle("autofilled", on);
    });
  };

  // The field ids still missing or invalid on this step; empty means it can
  // move on. Field ids go to analytics, so they must never carry values.
  const missingOf = (checks: Array<[string, boolean]>) =>
    checks.filter(([, ok]) => !ok).map(([id]) => id);

  const validate = (): string[] => {
    if (step === 1) return missingOf([["year", Boolean(draft.studentYear)]]);
    if (step === 2) {
      return missingOf([["subject", draft.studentSubjects.length > 0]]);
    }
    if (step === 3) {
      return missingOf([
        [
          "class_times",
          hasValidClassSelection(
            draft.studentYear,
            draft.studentSubjects,
            draft.classes
          ),
        ],
      ]);
    }
    if (step === 4) {
      draft.studentFirstName =
        getEl<HTMLInputElement>("studentFirstName")?.value.trim() ?? "";
      draft.studentLastName =
        getEl<HTMLInputElement>("studentLastName")?.value.trim() ?? "";
      markErr("studentFirstName", !draft.studentFirstName);
      markErr("studentLastName", !draft.studentLastName);
      return missingOf([
        ["studentFirstName", Boolean(draft.studentFirstName)],
        ["studentLastName", Boolean(draft.studentLastName)],
      ]);
    }
    if (step === 5) return missingOf([["children", students.length > 0]]);
    if (step === 6) {
      family.carerFirstName =
        getEl<HTMLInputElement>("carerFirstName")?.value.trim() ?? "";
      family.carerLastName =
        getEl<HTMLInputElement>("carerLastName")?.value.trim() ?? "";
      family.carerEmail =
        getEl<HTMLInputElement>("carerEmail")?.value.trim() ?? "";
      family.carerPhone =
        getEl<HTMLInputElement>("carerPhone")?.value.trim() ?? "";
      const emailOk = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(family.carerEmail);
      markErr("carerFirstName", !family.carerFirstName);
      markErr("carerLastName", !family.carerLastName);
      markErr("carerEmail", !emailOk);
      markErr("carerPhone", !family.carerPhone);
      return missingOf([
        ["carerFirstName", Boolean(family.carerFirstName)],
        ["carerLastName", Boolean(family.carerLastName)],
        ["carerEmail", emailOk],
        ["carerPhone", Boolean(family.carerPhone)],
      ]);
    }
    if (step === 7) {
      const emName = getEl<HTMLInputElement>("emName")?.value.trim() ?? "";
      const split = splitFullName(emName);
      family.emergencyContactFirstName = split.firstName;
      family.emergencyContactLastName = split.lastName;
      family.emergencyContactPhone =
        getEl<HTMLInputElement>("emPhone")?.value.trim() ?? "";
      family.emergencyContactRelation =
        getEl<HTMLInputElement>("emRelation")?.value.trim() ?? "";
      const referralSource =
        getEl<HTMLSelectElement>("referralSource")?.value ?? "";
      family.referralSource = isReferralSourceCode(referralSource)
        ? referralSource
        : "";
      family.referralSourceDetail =
        getEl<HTMLInputElement>("referralSourceDetail")?.value.trim() ?? "";
      family.termsAccepted = Boolean(
        getEl<HTMLInputElement>("termsAccepted")?.checked
      );

      markErr("emName", !emName);
      markErr("emPhone", !family.emergencyContactPhone);
      markErr("emRelation", !family.emergencyContactRelation);
      markErr("referralSource", !family.referralSource);
      getEl<HTMLElement>("termsCheck")?.classList.toggle(
        "err",
        !family.termsAccepted
      );
      const turnstileOk = Boolean(turnstileToken);
      markTurnstileErr(!turnstileOk);

      return missingOf([
        ["emName", Boolean(emName)],
        ["emPhone", Boolean(family.emergencyContactPhone)],
        ["emRelation", Boolean(family.emergencyContactRelation)],
        ["referralSource", Boolean(family.referralSource)],
        ["termsAccepted", family.termsAccepted],
        ["turnstile", turnstileOk],
      ]);
    }
    return [];
  };

  const render = () => {
    steps.forEach((stepEl) => {
      stepEl.classList.toggle("active", Number(stepEl.dataset.step) === step);
    });
    stepItems.forEach((item, index) => {
      item.classList.toggle("active", index + 1 === step);
      item.classList.toggle("done", index + 1 < step);
    });
    barFill.style.width = `${(step / TOTAL_REG_STEPS) * 100}%`;
    backBtn.disabled =
      step === 1 && students.length === 0 && editingIndex === null;
    nextBtn.disabled = isSubmitting;
    if (step === 3) {
      nextBtn.setAttribute("aria-describedby", "slotSelectionStatus");
    } else {
      nextBtn.removeAttribute("aria-describedby");
      nextBtn.removeAttribute("aria-disabled");
    }
    nextBtn.innerHTML =
      step === TOTAL_REG_STEPS
        ? 'Complete registration <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M20 6L9 17l-5-5"/></svg>'
        : 'Continue <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    if (step <= 2) syncChoiceUi();
    if (step === 3) buildSlots();
    if (step === 4) syncStudentInputs();
    if (step === 5) buildChildList();
    if (step === 7) {
      buildChildExtras();
      buildSummary();
      if (getEl<HTMLInputElement>("sameAsParent")?.checked) applySameAsParent();
      renderTurnstile();
    }
    updateChildChip();
    if (viewedStep !== step) {
      viewedStep = step;
      stepEnteredAt = Date.now();
      track("registration_step_viewed", stepProps());
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async () => {
    if (isSubmitting) return;
    isSubmitting = true;
    nextBtn.disabled = true;
    nextBtn.textContent = "Submitting...";

    track("registration_submitted", {
      child_count: students.length,
      years: Array.from(new Set(students.map((student) => student.studentYear))),
      subjects: Array.from(
        new Set(students.flatMap((student) => student.studentSubjects))
      ),
      class_count: students.reduce(
        (count, student) => count + student.classes.length,
        0
      ),
      referral_source: family.referralSource || null,
      has_referral_code: Boolean(family.referralCode),
      total_time_ms: Date.now() - pageOpenedAt,
    });

    let statusCode: number | null = null;
    turnstileServerRejected = false;
    showTurnstileHelp(false);
    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          family: trimStringsDeep(family),
          students: students.map((student) => trimStringsDeep(student)),
          turnstileToken,
          analyticsId: analyticsDistinctId(),
        }),
      });
      if (!response.ok) {
        statusCode = response.status;
        throw new Error("Registration API request failed.");
      }
      submitted = true;
      const result = (await response.json().catch(() => ({}))) as {
        enrolmentIds?: unknown;
        registrationGroupId?: unknown;
      };
      track("registration_succeeded", {
        enrolment_ids: Array.isArray(result.enrolmentIds)
          ? result.enrolmentIds.filter(
              (id): id is string => typeof id === "string"
            )
          : [],
        registration_group_id:
          typeof result.registrationGroupId === "string"
            ? result.registrationGroupId
            : null,
      });
      getEl<HTMLElement>("regProgress")?.style.setProperty("display", "none");
      document
        .querySelector<HTMLElement>(".reg-trial")
        ?.style.setProperty("display", "none");
      steps.forEach((stepEl) => stepEl.classList.remove("active"));
      getEl<HTMLElement>("regNav")?.style.setProperty("display", "none");
      getEl<HTMLElement>("childChip")?.setAttribute("hidden", "");
      const title = getEl<HTMLElement>("regTitle");
      if (title) title.textContent = "Registration complete";
      getEl<HTMLElement>("regIntro")?.style.setProperty("display", "none");
      const doneMessage = getEl<HTMLElement>("doneMsg");
      if (doneMessage) {
        const firstNames = students
          .map((student) => student.studentFirstName)
          .filter(Boolean);
        const nameList =
          firstNames.length > 1
            ? `${firstNames.slice(0, -1).join(", ")} and ${
                firstNames[firstNames.length - 1]
              }'s classes`
            : `${firstNames[0] || "your child"}'s class`;
        doneMessage.textContent = `Thanks, ${
          family.carerFirstName || "there"
        }! We'll confirm ${nameList} and free trial lesson${
          firstNames.length > 1 ? "s" : ""
        } within one business day.`;
      }
      getEl<HTMLElement>("regDone")?.classList.add("show");
    } catch (error) {
      console.error("Error submitting enrolment:", error);
      track("registration_failed", {
        status_code: statusCode,
        error: error instanceof Error ? error.message.slice(0, 200) : "unknown",
      });
      resetTurnstile();
      if (statusCode === 403) {
        // The server turned the check down. Everything typed is still here.
        turnstileServerRejected = true;
        turnstileFailed("server_rejected");
      } else {
        window.alert("Failed to submit enrolment.");
      }
      isSubmitting = false;
      nextBtn.disabled = false;
      render();
      if (statusCode === 403) {
        // After render(), which scrolls to the top of the page: the panel is
        // at the bottom of the step and is the only word on what happened.
        getEl<HTMLElement>("turnstileCheck")?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    }
  };

  document.querySelectorAll<HTMLButtonElement>("#yearGrid .choice").forEach((button) => {
    addListener(button, "click", () => {
      document
        .querySelectorAll<HTMLButtonElement>("#yearGrid .choice")
        .forEach((item) => item.classList.remove("selected"));
      button.classList.add("selected");
      const wasYear11 = isYear11();
      draft.studentYear = button.dataset.val ?? "";
      draft.classes = [];
      // Year 11 chooses courses and other years choose subjects, so a change
      // between them starts the choice again.
      if (wasYear11 !== isYear11()) draft.studentSubjects = [];
      markStarted();
      if (draft.studentYear) {
        track("registration_year_selected", {
          year: draft.studentYear,
          stage: stageOf(draft.studentYear),
        });
      }
    });
  });

  document
    .querySelectorAll<HTMLButtonElement>("#subjectGrid .choice")
    .forEach((button) => {
      addListener(button, "click", () => {
        const subject = fromDisplaySubject(button.dataset.val ?? "");
        const index = draft.studentSubjects.indexOf(subject);
        if (index >= 0) {
          draft.studentSubjects.splice(index, 1);
          button.classList.remove("selected");
        } else {
          draft.studentSubjects.push(subject);
          button.classList.add("selected");
        }
        draft.classes = [];
        markStarted();
        track("registration_subject_toggled", {
          subject,
          selected: index < 0,
          subject_count: draft.studentSubjects.length,
        });
      });
    });

  document
    .querySelectorAll<HTMLButtonElement>("#courseGrid .choice")
    .forEach((button) => {
      addListener(button, "click", () => {
        const code = button.dataset.val ?? "";
        const wasSelected = draft.studentSubjects.includes(code);
        draft.studentSubjects = toggleYear11Course(draft.studentSubjects, code);
        draft.classes = [];
        markStarted();
        syncChoiceUi();
        track("registration_subject_toggled", {
          subject: code,
          selected: !wasSelected,
          subject_count: draft.studentSubjects.length,
        });
      });
    });

  addListener(nextBtn, "click", () => {
    markStarted();
    const missing = validate();
    if (missing.length) {
      warn();
      if (step === 3) explainClassTimes();
      track("registration_step_blocked", {
        ...stepProps(),
        missing_fields: missing,
      });
      return;
    }
    track("registration_step_completed", {
      ...stepProps(),
      time_on_step_ms: Date.now() - stepEnteredAt,
    });
    if (step === 4) {
      const wasEditing = editingIndex !== null;
      commitDraft();
      track(wasEditing ? "registration_child_edited" : "registration_child_added", {
        child_count: students.length,
      });
      if (!wasEditing && students.length >= MAX_CHILDREN) {
        track("registration_child_limit_reached", {
          child_count: students.length,
        });
      }
      step = 5;
      render();
      return;
    }
    if (step < TOTAL_REG_STEPS) {
      step += 1;
      render();
      return;
    }
    void submit();
  });
  addListener(backBtn, "click", () => {
    track("registration_back_clicked", {
      from_step: step,
      from_step_name: stepName(step),
    });
    if (step === 1) {
      // Cancel adding/editing this child and return to the children list.
      if (students.length > 0 || editingIndex !== null) {
        editingIndex = null;
        draft = emptyStudent();
        step = 5;
        render();
      }
      return;
    }
    if (step === 5) {
      // Step back into the most recently added child's details.
      editingIndex = students.length - 1;
      draft = cloneStudent(students[editingIndex]);
      step = 4;
      render();
      return;
    }
    step -= 1;
    render();
  });
  addListener(getEl<HTMLButtonElement>("addChildBtn"), "click", () => {
    if (students.length >= MAX_CHILDREN) return;
    startChild(null);
  });

  document
    .querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
      ".reg-field input, .reg-field textarea"
    )
    .forEach((input) => {
      addListener(input, "input", () => {
        input.closest(".reg-field")?.classList.remove("err");
      });
    });

  addListener(getEl<HTMLInputElement>("termsAccepted"), "change", () => {
    getEl<HTMLElement>("termsCheck")?.classList.remove("err");
  });
  addListener(getEl<HTMLInputElement>("sameAsParent"), "change", () => {
    applySameAsParent();
    track("registration_same_as_parent_toggled", {
      on: Boolean(getEl<HTMLInputElement>("sameAsParent")?.checked),
    });
  });
  addListener(getEl<HTMLSelectElement>("referralSource"), "change", () => {
    updateReferralSource();
    track("registration_referral_source_selected", {
      source: family.referralSource || "none",
      has_detail_field: Boolean(
        referralSourceOption(family.referralSource)?.detailLabel
      ),
      from_referral_link: Boolean(family.referralCode),
    });
  });
  addListener(window, "pagehide", reportAbandoned);
  addListener(getEl<HTMLInputElement>("referralSourceDetail"), "input", () => {
    family.referralSourceDetail =
      getEl<HTMLInputElement>("referralSourceDetail")?.value.trim() ?? "";
    buildSummary();
  });

  const prefill = () => {
    let parsed: { year?: string; subject?: string } | null = null;
    const query = new URLSearchParams(window.location.search);
    const queryYear = query.get("year");
    const querySubject = query.get("subject");
    if (queryYear || querySubject) {
      if (entry === "direct") entry = "query_prefill";
      parsed = {
        year: queryYear
          ? queryYear.startsWith("Year ")
            ? queryYear
            : `Year ${queryYear}`
          : undefined,
        subject: querySubject ?? undefined,
      };
    } else {
      const raw = window.localStorage.getItem("tenacity_prefill");
      if (raw) {
        if (entry === "direct") entry = "hero_prefill";
        window.localStorage.removeItem("tenacity_prefill");
        try {
          parsed = JSON.parse(raw) as { year?: string; subject?: string };
        } catch {
          parsed = null;
        }
      }
    }

    if (!parsed) return;
    if (parsed.year) {
      const yearButton = document.querySelector<HTMLButtonElement>(
        `#yearGrid .choice[data-val="${parsed.year}"]`
      );
      if (yearButton) {
        yearButton.classList.add("selected");
        draft.studentYear = parsed.year;
        prefilledYear = parsed.year;
      }
    }
    // A Year 11 family still chooses the level, so only the year carries over.
    if (parsed.subject && draft.studentYear !== YEAR_11) {
      const subjects =
        parsed.subject === "Maths & English"
          ? ["Mathematics", "English"]
          : [parsed.subject];
      subjects.forEach((subject) => {
        const subjectButton = document.querySelector<HTMLButtonElement>(
          `#subjectGrid .choice[data-val="${subject}"]`
        );
        if (!subjectButton) return;
        subjectButton.classList.add("selected");
        const storedSubject = fromDisplaySubject(subject);
        if (!draft.studentSubjects.includes(storedSubject)) {
          draft.studentSubjects.push(storedSubject);
          prefilledSubjects = [...draft.studentSubjects];
        }
      });
    }
  };

  setupReferralSource();
  applyReferralLink();
  prefill();
  render();

  const slotsRequestedAt = Date.now();
  void getDocs(collection(db, "classes"))
    .then((querySnapshot) => {
      classSlots = querySnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      }));
      track("registration_class_slots_loaded", {
        total: classSlots.length,
        with_spots: classSlots.filter((slot) => {
          const remaining = classSpotsRemaining(slot);
          return remaining === null || remaining > 0;
        }).length,
        load_ms: Date.now() - slotsRequestedAt,
      });
      if (step === 3) buildSlots();
    })
    .catch((error) => {
      console.error("Error loading class slots:", error);
      track("registration_class_slots_failed", {
        error: error instanceof Error ? error.message.slice(0, 200) : "unknown",
      });
      slotList.innerHTML =
        '<p class="slot-hint">Class times could not be loaded. Please contact us and we will help you register.</p>';
    });

  return () => {
    // Leaving through client-side navigation never fires pagehide.
    reportAbandoned();
    cleanups.forEach((cleanup) => cleanup());
    if (turnstileRetry) window.clearTimeout(turnstileRetry);
    if (turnstileScriptWait) window.clearTimeout(turnstileScriptWait);
  };
};

const DesignRuntime = ({ page }: DesignRuntimeProps) => {
  useEffect(() => {
    return setupDesignInteractions(page);
  }, [page]);

  return null;
};

export default DesignRuntime;
