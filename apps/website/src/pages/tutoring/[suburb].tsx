import { SUBURBS } from "@lib/suburbs";
import DesignPage from "@modules/design/DesignPage";
import { getSuburbStaticProps } from "@modules/design/staticHtml";
import type { DesignStaticProps } from "@modules/design/staticHtml";
import type { GetStaticPaths, GetStaticProps } from "next";

// One page per suburb in src/lib/suburbs.ts (WEB-21), e.g. /tutoring/riverwood.
export const getStaticPaths: GetStaticPaths = () => ({
  paths: SUBURBS.map((suburb) => ({ params: { suburb: suburb.slug } })),
  fallback: false,
});

export const getStaticProps: GetStaticProps<DesignStaticProps> = ({
  params,
}) => ({
  props: getSuburbStaticProps(String(params?.suburb)),
});

export default function SuburbPage(props: DesignStaticProps) {
  return <DesignPage {...props} page="suburb" />;
}
