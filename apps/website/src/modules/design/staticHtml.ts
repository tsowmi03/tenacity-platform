import { BUSINESS, FEES } from "@lib/site";
import { SUBURBS, findSuburb, suburbPath } from "@lib/suburbs";
import type { Suburb } from "@lib/suburbs";
import fs from "fs";
import path from "path";

export type DesignPageName =
  | "home.html"
  | "programs.html"
  | "about.html"
  | "contact.html"
  | "register.html"
  | "suburb.html";

export type DesignFaq = { question: string; answer: string };

export type DesignStaticProps = {
  html: string;
  title: string;
  description: string;
  /** The page's FAQ accordion as plain text, for structured data. */
  faqs: DesignFaq[];
};

const decodeHtml = (value: string) =>
  value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&ndash;/g, "-")
    .replace(/&mdash;/g, "-");

const plainText = (value: string) =>
  decodeHtml(value.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();

/**
 * Reads the questions and answers out of a page's FAQ accordion, so the
 * structured data always says what the page says.
 */
export const extractFaqs = (html: string): DesignFaq[] => {
  const items =
    html.match(/<div class="faq-item">[\s\S]*?<\/div><\/div>/g) ?? [];
  return items.flatMap((item) => {
    const question = item.match(/<button class="faq-q">([\s\S]*?)<span/)?.[1];
    const answer = item.match(
      /<div class="faq-a-inner">([\s\S]*?)<\/div><\/div>/
    )?.[1];
    return question && answer
      ? [{ question: plainText(question), answer: plainText(answer) }]
      : [];
  });
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Links to every suburb page, added to the footer of each design page. */
const footerAreas = () =>
  `<div class="footer-areas"><span>Tutoring near you</span>${SUBURBS.map(
    (suburb) =>
      `<a href="${suburbPath(suburb.slug)}">${escapeHtml(suburb.name)}</a>`
  ).join("")}</div>`;

const transformDesignHtml = (html: string) => {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (!bodyMatch) {
    throw new Error("Design HTML is missing a body element.");
  }

  return bodyMatch[1]
    .replace(/<script\b[^>]*><\/script>/gi, "")
    .replace(/href="Tenacity Homepage\.html(#.*?)?"/g, (_match, hash = "") => {
      return `href="/${hash}"`;
    })
    .replace(/href="Programs\.html(#.*?)?"/g, (_match, hash = "") => {
      return `href="/programs${hash}"`;
    })
    .replace(/href="About\.html(#.*?)?"/g, (_match, hash = "") => {
      return `href="/about${hash}"`;
    })
    .replace(/href="Contact\.html(#.*?)?"/g, (_match, hash = "") => {
      return `href="/contact${hash}"`;
    })
    .replace(/href="Register\.html(#.*?)?"/g, (_match, hash = "") => {
      return `href="/register${hash}"`;
    })
    .replace(/(src|href)="assets\//g, '$1="/claude-design/')
    .replace(
      /<a href="#">Terms &amp; Conditions<\/a>/g,
      '<span class="footer-legal"><a href="/terms">Terms &amp; Conditions</a><a href="/privacy">Privacy Policy</a></span>'
    )
    .replace(
      '<div class="footer-bot">',
      `${footerAreas()}<div class="footer-bot">`
    )
    .trim();
};

const readDesignSource = (pageName: DesignPageName) =>
  fs.readFileSync(
    path.join(process.cwd(), "src", "modules", "design", "static", pageName),
    "utf8"
  );

const designProps = (source: string): DesignStaticProps => {
  const title =
    source.match(/<title>(.*?)<\/title>/i)?.[1] ??
    "Tenacity Tutoring | Determination Meets Success";
  const description =
    source.match(/<meta name="description" content="([^"]*)"/i)?.[1] ?? "";

  return {
    html: transformDesignHtml(source),
    title: decodeHtml(title),
    description: decodeHtml(description),
    faqs: extractFaqs(source),
  };
};

export const getDesignStaticProps = (
  pageName: DesignPageName
): DesignStaticProps => designProps(readDesignSource(pageName));

// ----- Suburb pages (WEB-21) -----------------------------------------------

/** "16:00" -> "4pm", "16:30" -> "4:30pm". */
const clockTime = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const hour = hours % 12 || 12;
  const suffix = hours < 12 ? "am" : "pm";
  return minutes
    ? `${hour}:${String(minutes).padStart(2, "0")}${suffix}`
    : `${hour}${suffix}`;
};

const WALK_ICON =
  '<circle cx="13" cy="4" r="2"/><path d="M7 21l3-7 3 2v5M10 14l1-5 4 3 3 1M11 9L8 10l-1 3"/>';
const TRAVEL_ICONS: Record<string, string> = {
  "On foot": WALK_ICON,
  "From the station": WALK_ICON,
  "By train":
    '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l2-4M15 21l-2-4"/><circle cx="9" cy="14" r=".6" fill="currentColor"/><circle cx="15" cy="14" r=".6" fill="currentColor"/>',
  "By car":
    '<path d="M5 17H3v-5l2-5h14l2 5v5h-2"/><path d="M3 12h18"/><circle cx="7.5" cy="17" r="2"/><circle cx="16.5" cy="17" r="2"/><path d="M9.5 17h5"/>',
};

const suburbTokens = (suburb: Suburb): Record<string, string> => {
  const { address, openingHours } = BUSINESS;
  const fullAddress = `${address.street}, ${address.suburb} ${address.state} ${address.postcode}`;
  const days = `${openingHours.days[0]} to ${
    openingHours.days[openingHours.days.length - 1]
  }`;
  const times = `${clockTime(openingHours.opens)} to ${clockTime(
    openingHours.closes
  )}`;
  // Years 5-6 and Years 7-10: the one-hour classes running now.
  const [primary, high] = FEES.filter((fee) => fee.hours === 1);

  const faqs = [
    ...suburb.faqs,
    {
      question: "When are classes, and what do they cost?",
      answer: `Classes run ${days}, ${times}, in one-hour sessions. ${primary.years} are $${primary.price} per hour and ${high.years} are $${high.price} per hour. The first lesson is a free trial.`,
    },
  ];

  return {
    title: escapeHtml(suburb.title),
    description: escapeHtml(suburb.description),
    name: escapeHtml(suburb.name),
    postcode: suburb.postcode,
    heading: escapeHtml(suburb.heading),
    intro: escapeHtml(suburb.intro),
    distanceKey: escapeHtml(suburb.distance.key),
    distanceLabel: escapeHtml(suburb.distance.label),
    hoursDays: days,
    hoursTimes: `${times}, after school`,
    hoursSentence: `${days}, ${times}`,
    address: escapeHtml(fullAddress),
    street: escapeHtml(address.street),
    travelHeading: escapeHtml(suburb.travelHeading),
    travelItems: suburb.travel
      .map(
        (item, index) =>
          `      <div class="pillar reveal${index ? ` d${index}` : ""}">
        <div class="p-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${
            TRAVEL_ICONS[item.heading] ?? TRAVEL_ICONS["By car"]
          }</svg></div>
        <h3>${escapeHtml(item.heading)}</h3>
        <p>${escapeHtml(item.text)}</p>
      </div>`
      )
      .join("\n"),
    mapEmbedUrl: `https://www.google.com/maps?q=${encodeURIComponent(
      fullAddress
    )}&amp;output=embed`,
    directionsUrl: `https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(
      fullAddress
    )}`,
    schoolsNote: escapeHtml(suburb.schoolsNote),
    schoolChips: suburb.schools
      .map((school) => `        <span class="chip">${escapeHtml(school)}</span>`)
      .join("\n"),
    primaryYears: primary.years,
    primaryPrice: String(primary.price),
    highYears: high.years,
    highPrice: String(high.price),
    faqItems: faqs
      .map(
        (faq) =>
          `        <div class="faq-item">
          <button class="faq-q">${escapeHtml(
            faq.question
          )} <span class="faq-ic"></span></button>
          <div class="faq-a"><div class="faq-a-inner">${escapeHtml(
            faq.answer
          )}</div></div>
        </div>`
      )
      .join("\n"),
    otherSuburbs: SUBURBS.filter((other) => other.slug !== suburb.slug)
      .map(
        (other) =>
          `<a href="${suburbPath(other.slug)}" class="inline-link">${escapeHtml(
            other.name
          )}</a>`
      )
      .join(", ")
      .replace(/, ([^,]*)$/, " and $1"),
  };
};

/** The suburb template with one suburb's facts filled in. */
export const suburbSource = (slug: string): string => {
  const suburb = findSuburb(slug);
  if (!suburb) throw new Error(`No suburb page for "${slug}".`);
  const tokens = suburbTokens(suburb);
  return readDesignSource("suburb.html").replace(
    /\{\{(\w+)\}\}/g,
    (_match, name: string) => {
      if (!(name in tokens)) {
        throw new Error(`suburb.html uses an unknown token: ${name}`);
      }
      return tokens[name];
    }
  );
};

export const getSuburbStaticProps = (slug: string): DesignStaticProps =>
  designProps(suburbSource(slug));
