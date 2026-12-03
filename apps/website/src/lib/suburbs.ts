/**
 * The suburb pages (WEB-21): one page for each suburb in
 * `BUSINESS.areaServed`, at /tutoring/<slug>.
 *
 * Everything here is local fact, different on every page: how far the centre
 * is, how to get there and which schools are close by. Distances were
 * measured from 16 Broadarrow Road on OpenStreetMap in December 2026. The
 * schools are the ones nearest each suburb; naming one does not say its
 * students come to Tenacity.
 *
 * The shared parts of the page (fees, hours, year levels) are filled in from
 * src/lib/site.ts by src/modules/design/staticHtml.ts. See docs/seo.md.
 */

export type SuburbTravel = { heading: string; text: string };

export type SuburbFaq = { question: string; answer: string };

export type Suburb = {
  /** The last part of the address: /tutoring/<slug>. */
  slug: string;
  name: string;
  postcode: string;
  /** Browser title and search result heading. */
  title: string;
  /** Search result description, about 155 characters. */
  description: string;
  /** The page's main heading. */
  heading: string;
  /** The paragraph under the heading. */
  intro: string;
  /** Two short lines for the facts strip under the heading. */
  distance: { key: string; label: string };
  /** The heading of the travel section. */
  travelHeading: string;
  /** Three ways to get to the centre, in the order shown. */
  travel: [SuburbTravel, SuburbTravel, SuburbTravel];
  /** A sentence about the schools near this suburb. */
  schoolsNote: string;
  /** Official school names, nearest first. */
  schools: string[];
  /** Questions about this suburb only. The fees question is added to each. */
  faqs: SuburbFaq[];
};

export const SUBURBS: Suburb[] = [
  {
    slug: "narwee",
    name: "Narwee",
    postcode: "2209",
    title: "Maths & English Tutoring in Narwee - Tenacity Tutoring",
    description:
      "Small-group Maths and English tutoring in Narwee for Years 5 to 10, a six-minute walk from Narwee station on Broadarrow Road. First lesson is a free trial.",
    heading: "Maths & English tutoring in Narwee",
    intro:
      "Tenacity Tutoring is in Narwee itself, at 16 Broadarrow Road - about 400 metres from Narwee station and the shops. Classes are small groups of up to four, for students from Year 5 to Year 10.",
    distance: { key: "In Narwee", label: "400 m from the station" },
    travelHeading: "A short walk from Narwee station",
    travel: [
      {
        heading: "On foot",
        text: "From Narwee station it is about 400 metres - a six-minute walk east along Broadarrow Road.",
      },
      {
        heading: "By train",
        text: "Narwee is on the T8 line, so students coming from Riverwood, Beverly Hills or Kingsgrove can get off here and walk.",
      },
      {
        heading: "By car",
        text: "The centre is on Broadarrow Road, between the Narwee shops and King Georges Road.",
      },
    ],
    schoolsNote:
      "Narwee Public School is on Broadarrow Road too, around half a kilometre from the centre.",
    schools: [
      "Narwee Public School",
      "Beverly Hills Girls High School",
      "Regina Coeli Catholic Primary School",
    ],
    faqs: [
      {
        question: "Where in Narwee is Tenacity Tutoring?",
        answer:
          "At 16 Broadarrow Road, Narwee NSW 2209. It is about 400 metres east of Narwee station, between the Narwee shops and King Georges Road.",
      },
      {
        question: "Can my child walk to tutoring from Narwee station?",
        answer:
          "Yes. It is about a six-minute walk along Broadarrow Road. Narwee is on the T8 line, one stop from both Riverwood and Beverly Hills.",
      },
      {
        question: "Do you tutor students from Narwee schools?",
        answer:
          "We tutor students from any school. Each session starts with your child's next school assessment and their current classwork, so the tutoring follows what their own school is teaching.",
      },
    ],
  },
  {
    slug: "beverly-hills",
    name: "Beverly Hills",
    postcode: "2209",
    title: "Maths & English Tutoring near Beverly Hills - Tenacity Tutoring",
    description:
      "Small-group Maths and English tutoring for Beverly Hills families, Years 5 to 10. A ten-minute walk from Beverly Hills station. First lesson is a free trial.",
    heading: "Maths & English tutoring near Beverly Hills",
    intro:
      "Our centre is just off King Georges Road, at 16 Broadarrow Road in Narwee - about 700 metres from Beverly Hills station. Classes are small groups of up to four, for students from Year 5 to Year 10.",
    distance: { key: "Next to Beverly Hills", label: "700 m from the station" },
    travelHeading: "Ten minutes on foot from Beverly Hills station",
    travel: [
      {
        heading: "On foot",
        text: "From Beverly Hills station it is about 700 metres - a ten-minute walk along King Georges Road and then Broadarrow Road.",
      },
      {
        heading: "By car",
        text: "Turn off King Georges Road onto Broadarrow Road. The centre is a couple of minutes from the Beverly Hills shops.",
      },
      {
        heading: "By train",
        text: "Beverly Hills is on the T8 line. The centre sits between Beverly Hills and Narwee stations, so either one works.",
      },
    ],
    schoolsNote:
      "Beverly Hills Girls High School is at the King Georges Road end of Broadarrow Road, about 400 metres from the centre.",
    schools: [
      "Beverly Hills Girls High School",
      "Regina Coeli Catholic Primary School",
      "Beverly Hills North Public School",
      "Beverly Hills Public School",
    ],
    faqs: [
      {
        question: "How far is Tenacity Tutoring from Beverly Hills?",
        answer:
          "The centre is at 16 Broadarrow Road, Narwee, about 700 metres from Beverly Hills station. That is a ten-minute walk, or a couple of minutes by car from King Georges Road.",
      },
      {
        question: "Which station is closer, Beverly Hills or Narwee?",
        answer:
          "Narwee is slightly closer, at about 400 metres. Beverly Hills station is about 700 metres away. Both are on the T8 line.",
      },
      {
        question: "Do you tutor students from Beverly Hills schools?",
        answer:
          "We tutor students from any school. Each session starts with your child's next school assessment and their current classwork, so the tutoring follows what their own school is teaching.",
      },
    ],
  },
  {
    slug: "riverwood",
    name: "Riverwood",
    postcode: "2210",
    title: "Maths & English Tutoring near Riverwood - Tenacity Tutoring",
    description:
      "Small-group Maths and English tutoring for Riverwood families, Years 5 to 10. One train stop from Riverwood, or about 3 km by car. First lesson is a free trial.",
    heading: "Maths & English tutoring near Riverwood",
    intro:
      "Our centre is in Narwee, the next suburb east of Riverwood - one stop on the train, or about 3 km by road. Classes are small groups of up to four, for students from Year 5 to Year 10.",
    distance: { key: "One stop from Riverwood", label: "About 3 km by road" },
    travelHeading: "One stop on the train from Riverwood",
    travel: [
      {
        heading: "By train",
        text: "Riverwood and Narwee are next to each other on the T8 line. Narwee is one stop towards the city.",
      },
      {
        heading: "From the station",
        text: "From Narwee station it is about 400 metres - a six-minute walk east along Broadarrow Road.",
      },
      {
        heading: "By car",
        text: "The centre is about 3 km east of Riverwood station, roughly a ten-minute drive.",
      },
    ],
    schoolsNote:
      "Riverwood has two public primary schools, Riverwood Public School and Hannans Road Public School.",
    schools: [
      "Riverwood Public School",
      "Hannans Road Public School",
      "St Joseph's Catholic Primary School",
      "Georges River College Peakhurst Campus",
    ],
    faqs: [
      {
        question: "How far is Tenacity Tutoring from Riverwood?",
        answer:
          "The centre is at 16 Broadarrow Road, Narwee, about 3 km by road from Riverwood station. That is roughly a ten-minute drive.",
      },
      {
        question: "Can my child get there by train from Riverwood?",
        answer:
          "Yes. Narwee is the next stop after Riverwood on the T8 line towards the city. From Narwee station the centre is about a six-minute walk along Broadarrow Road.",
      },
      {
        question: "Do you tutor students from Riverwood schools?",
        answer:
          "We tutor students from any school. Each session starts with your child's next school assessment and their current classwork, so the tutoring follows what their own school is teaching.",
      },
    ],
  },
  {
    slug: "peakhurst",
    name: "Peakhurst",
    postcode: "2210",
    title: "Maths & English Tutoring near Peakhurst - Tenacity Tutoring",
    description:
      "Small-group Maths and English tutoring for Peakhurst families, Years 5 to 10, about 4 km away in Narwee. Year 11 classes from 2027. First lesson is a free trial.",
    heading: "Maths & English tutoring near Peakhurst",
    intro:
      "Our centre is in Narwee, about 4 km north-east of Peakhurst - roughly a ten-minute drive. Classes are small groups of up to four, for students from Year 5 to Year 10, with Year 11 starting in 2027.",
    distance: { key: "About 4 km from Peakhurst", label: "Roughly 10 minutes by car" },
    travelHeading: "About ten minutes by car from Peakhurst",
    travel: [
      {
        heading: "By car",
        text: "The centre is about 4 km north-east of Peakhurst, roughly a ten-minute drive. Driving is the simplest way to get here.",
      },
      {
        heading: "By train",
        text: "Peakhurst has no station of its own. The nearest one on our line is Riverwood, one stop from Narwee on the T8.",
      },
      {
        heading: "From the station",
        text: "From Narwee station it is about 400 metres - a six-minute walk east along Broadarrow Road.",
      },
    ],
    schoolsNote:
      "Georges River College Peakhurst Campus runs to Year 10, and students then move to the Oatley Senior Campus. Our Year 11 classes start in 2027.",
    schools: [
      "Peakhurst Public School",
      "Peakhurst West Public School",
      "Peakhurst South Public School",
      "Georges River College Peakhurst Campus",
    ],
    faqs: [
      {
        question: "How far is Tenacity Tutoring from Peakhurst?",
        answer:
          "The centre is at 16 Broadarrow Road, Narwee, about 4 km by road from Peakhurst. That is roughly a ten-minute drive.",
      },
      {
        question: "Is there public transport from Peakhurst?",
        answer:
          "Peakhurst has no train station, so most of the trip is by road. The nearest station on our line is Riverwood, one stop from Narwee on the T8. From Narwee station the centre is about a six-minute walk.",
      },
      {
        question: "Do you take students after Year 10?",
        answer:
          "Year 11 Maths and English classes start in 2027, with Year 12 in 2028. That suits students finishing Year 10 at a Years 7 to 10 school, such as Georges River College Peakhurst Campus.",
      },
    ],
  },
  {
    slug: "kingsgrove",
    name: "Kingsgrove",
    postcode: "2208",
    title: "Maths & English Tutoring near Kingsgrove - Tenacity Tutoring",
    description:
      "Small-group Maths and English tutoring for Kingsgrove families, Years 5 to 10. Two train stops from Kingsgrove, or about 3 km by car. First lesson is a free trial.",
    heading: "Maths & English tutoring near Kingsgrove",
    intro:
      "Our centre is in Narwee, about 3 km west of Kingsgrove - two stops on the train, or a short drive down King Georges Road. Classes are small groups of up to four, for students from Year 5 to Year 10.",
    distance: { key: "Two stops from Kingsgrove", label: "About 3 km by road" },
    travelHeading: "Two stops on the train from Kingsgrove",
    travel: [
      {
        heading: "By train",
        text: "Kingsgrove, Beverly Hills and Narwee are consecutive stops on the T8 line. Get off at Narwee, or one stop earlier at Beverly Hills.",
      },
      {
        heading: "From the station",
        text: "The centre is about 400 metres from Narwee station, a six-minute walk, and about 700 metres from Beverly Hills station, a ten-minute walk.",
      },
      {
        heading: "By car",
        text: "About 3 km from Kingsgrove station, roughly a ten-minute drive: down King Georges Road, then onto Broadarrow Road.",
      },
    ],
    schoolsNote:
      "Kingsgrove has two public high schools, Kingsgrove High School and Kingsgrove North High School.",
    schools: [
      "Kingsgrove Public School",
      "Kingsgrove High School",
      "Kingsgrove North High School",
      "Our Lady of Fatima Catholic Primary School",
      "St Ursula's College",
    ],
    faqs: [
      {
        question: "How far is Tenacity Tutoring from Kingsgrove?",
        answer:
          "The centre is at 16 Broadarrow Road, Narwee, about 3 km by road from Kingsgrove station. That is roughly a ten-minute drive down King Georges Road.",
      },
      {
        question: "Can my child get there by train from Kingsgrove?",
        answer:
          "Yes. Narwee is two stops from Kingsgrove on the T8 line, heading away from the city. The centre is a six-minute walk from Narwee station, or a ten-minute walk from Beverly Hills station.",
      },
      {
        question: "Do you tutor students from Kingsgrove schools?",
        answer:
          "We tutor students from any school. Each session starts with your child's next school assessment and their current classwork, so the tutoring follows what their own school is teaching.",
      },
    ],
  },
];

/** The address of a suburb's page. */
export const suburbPath = (slug: string) => `/tutoring/${slug}`;

export const SUBURB_PATHS = SUBURBS.map((suburb) => suburbPath(suburb.slug));

export const findSuburb = (slug: string) =>
  SUBURBS.find((suburb) => suburb.slug === slug);
