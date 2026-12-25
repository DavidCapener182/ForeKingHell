"use client";

import dynamic from "next/dynamic";
import { lazy, Suspense } from "react";

import { MarketingFaq } from "./marketing-faq";

const SampleProductTour = dynamic(
  () =>
    import("@/components/marketing/sample-product-tour").then((module) => module.SampleProductTour),
  { ssr: false, loading: MarketingSectionPlaceholder },
);
// Keep the WebGL runtime and example plan out of the landing page's preload list.
const CourseTwinShowcase = lazy(async () => {
  const { CourseTwinShowcase } = await import("@/components/marketing/course-twin-showcase");
  return { default: CourseTwinShowcase };
});
const ScrollProductStory = dynamic(
  () =>
    import("@/components/marketing/scroll-product-story").then(
      (module) => module.ScrollProductStory,
    ),
  { loading: MarketingStoryPlaceholder },
);

export function LazySampleProductTour() {
  return <SampleProductTour />;
}

export function LazyCourseTwinShowcase() {
  return (
    <Suspense fallback={<MarketingSectionPlaceholder />}>
      <CourseTwinShowcase />
    </Suspense>
  );
}

export function LazyMarketingFaq() {
  return <MarketingFaq />;
}

export function LazyScrollProductStory() {
  return <ScrollProductStory />;
}

function MarketingSectionPlaceholder() {
  return <div className="min-h-[36rem]" aria-hidden />;
}

function MarketingStoryPlaceholder() {
  return <div className="min-h-[44rem]" aria-hidden />;
}
