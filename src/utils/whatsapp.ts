import { site } from '../config/site';

export function buildWhatsAppHref(message: string) {
  return site.whatsappNumber
    ? `https://wa.me/${site.whatsappNumber}?text=${encodeURIComponent(message)}`
    : undefined;
}

export function buildDefaultEnquiryMessage() {
  return `${site.defaultEnquiryMessage.en}\n${site.defaultEnquiryMessage.zh}`;
}

export function buildTrainingEnquiryMessage(titleEn: string, titleZh: string) {
  return `Hi, I would like to enquire about ProTrain Haus ${titleEn} training.\n您好，我想咨询 ProTrain Haus 的${titleZh}培训。`;
}

export function buildCourseEnquiryMessage(titleEn: string, customMessage?: string) {
  return customMessage ?? `Hi, I'm interested in the ${titleEn} course. I'd like to know more.`;
}
