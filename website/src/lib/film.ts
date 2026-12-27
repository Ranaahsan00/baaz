import { VIDEO } from "@/content/video";

const { transcript: _, ...film } = VIDEO;
/** The film without its words, which only the video page needs. */
export const FILM = film;
