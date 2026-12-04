// Fixed copy that only the report uses. Shared texts (stamp, headline, advice, notice) come from analysis/texts.
export const BAR_PRINT = 'Print or save as PDF';
export const BAR_READY = 'Ready to hand to an environmental professional.';
export const BAR_BACK = '← Back to the map';
export const LETTERHEAD_SUB = 'Historical land-use review';
export const LETTERHEAD_RIGHT = 'Fire insurance maps';
export const FOOTER_LINE = 'A review of historical sources for a Phase I, by an environmental professional.';
export const NO_LOT_HEAD = 'Pick a lot first';
export const NO_LOT_TEXT = 'The report describes one lot. Choose a place on the map and open the report from its card.';
export const NO_RISKS = 'No risk uses within 150 m on the processed sheets.';
export const NO_LIBRARY = 'No located sheets cover this point.';
export const OUTSIDE_RECORD = 'The point is outside the blocks Underlot read, so there is no lot record.';
export const OUTSIDE_GAPS = 'No block was read at this point. The Library of Congress sheets above may still show what stood here.';
export const SELLER = 'Ask the seller for tank removal papers and earlier environmental studies.';
export const INTERVIEW = 'Interview previous owners and neighbors about the uses of the corner.';
export const phaseOne = 'Ask an environmental professional about a Phase I study.';
export const aerial = (lastYear: number) => `Check aerial photos and directories, especially after ${lastYear}.`;
export const GEOREF_OIM = 'from OldInsuranceMaps.net refined with OpenStreetMap street crossings';
export const GEOREF_OSM = '(OpenStreetMap street crossings)';
export function methodText(oim: boolean, readers: string): string {
  const cp = oim ? GEOREF_OIM : GEOREF_OSM;
  return `The sheets were placed on today's map with control points ${cp}. Buildings were traced by color with computer vision (OpenCV) and the labels were read by AI (${readers}).`;
}
export function reviewText(reviewer: string, correct: number, proposed: number): string {
  return `${reviewer} reviewed each proposed risk use on the sheet crop: ${correct} of ${proposed} were right and the rest were corrected before this report.`;
}
export const METHOD_NOTE_PLACE = 'Location error is the distance between the sheet and today\'s map at the control points.';
