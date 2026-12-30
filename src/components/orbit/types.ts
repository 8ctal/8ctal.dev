import type { TourStrings } from "../tour/GuidedTour";

// The slice of an already-localized project (useLanguage().projects) that the
// orbit reads. The rest of the entry travels through untouched to the modal.
export type Project = {
    id: string;
    title: string;
    imagePath: string;
    category: string;
    subtitle?: string;
    technologies?: string[];
    link?: string;
};

export type OrbitStrings = {
    region: string;
    word: string;
    hint: string;
    skip: string;
    previous: string;
    next: string;
    goTo: (title: string) => string;
};

/** A tour step's words, for whoever points with a mouse and for fingers. */
type TourWords = { title: string; mouse: string; touch: string };

/** The guided tour's strings (`tour` in constants/ui.js). */
export type OrbitTourStrings = TourStrings & {
    help: string;
    orbit: { turn: TourWords; tech: TourWords; open: TourWords };
};

export type ShowcaseStrings = {
    title: string;
    viewDetails: string;
    viewProject: string;
};
