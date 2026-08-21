import { site } from '../config/site';

export function buildWhatsAppHref(message: string) {
  return site.whatsappNumber
    ? `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(message)}`
    : undefined;
}

export function buildDefaultEnquiryMessage() {
  return buildRecommendationMessage();
}

export function buildTrainingEnquiryMessage(titleEn: string, titleZh: string) {
  return buildRecommendationMessage(`${titleEn} / ${titleZh}`);
}

export function buildCourseEnquiryMessage(titleEn: string, customMessage?: string) {
  return customMessage ?? buildRecommendationMessage(titleEn);
}

function buildRecommendationMessage(trainingArea = '') {
  return [
    site.defaultEnquiryMessage.en,
    site.defaultEnquiryMessage.zh,
    '',
    `Training area: ${trainingArea}`,
    "Helper's experience:",
    'Skills I would like her to improve:',
  ].join('\n');
}
