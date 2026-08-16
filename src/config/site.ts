const whatsappNumber = (import.meta.env.PUBLIC_WHATSAPP_NUMBER ?? '').replace(/\D/g, '');

export const site = {
  brandName: 'ProTrain Haus',
  prototypeMode: true,
  whatsappNumber,
  classLocation: {
    confirmed: false,
    addressEn: '',
    addressZh: '',
    mapUrl: '',
  },
  socials: {},
  seo: {
    title: 'Courses | ProTrain Haus',
    description: 'Explore practical Cooking, Home Care and Infant Care training from ProTrain Haus.',
  },
  defaultEnquiryMessage: {
    en: 'Hi, I would like to enquire about ProTrain Haus training.',
    zh: '您好，我想咨询 ProTrain Haus 的培训服务。',
  },
} as const;
