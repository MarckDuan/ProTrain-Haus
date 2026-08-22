const whatsappNumber = (import.meta.env.PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');

export const site = {
  brandName: 'ProTrain Haus',
  prototypeMode: true,
  whatsappNumber,
  classLocation: {
    confirmed: true,
    addressEn: '35 The Inglewood, Singapore 575064',
    addressZh: '35 The Inglewood，新加坡 575064',
    mapUrl: 'https://www.google.com/maps/search/?api=1&query=35%20The%20Inglewood%20Singapore%20575064',
  },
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
