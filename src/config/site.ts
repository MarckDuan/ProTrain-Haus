const whatsappNumber = (import.meta.env.PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');

export const site = {
  brandName: 'ProTrain Haus',
  prototypeMode: true,
  whatsappNumber,
  socials: {},
  seo: {
    title: 'Courses | ProTrain Haus',
    description: 'Explore practical Cooking, Home Care, Mother & Infant Care and Home Beauty & Wellness training from ProTrain Haus.',
  },
  defaultEnquiryMessage: {
    en: 'Hi, I would like a training recommendation for my helper.',
    zh: '您好，我想为我的女佣获取合适的培训建议。',
  },
} as const;
