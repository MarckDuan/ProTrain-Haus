export interface TrainingOption {
  id: string;
  titleEn: string;
  titleZh: string;
  priceEn: string;
  priceZh?: string;
  minimumZh?: string;
  descriptionEn: string;
  descriptionZh: string;
}

export const pricing = {
  headingEn: 'CHOOSE A TRAINING OPTION',
  headingZh: '选择适合您家庭的培训方式',
  options: [
    {
      id: 'single-class',
      titleEn: 'SINGLE CLASS',
      titleZh: '单节课程',
      priceEn: 'S$158',
      descriptionEn: 'For one selected course or a specific learning need.',
      descriptionZh: '适合体验指定课程，或针对一项具体需要进行学习。',
    },
    {
      id: 'four-class-series',
      titleEn: '4-CLASS SERIES',
      titleZh: '四节系列课程',
      priceEn: 'S$568',
      descriptionEn: 'Four class credits, shareable with friends, subject to programme terms.',
      descriptionZh: '四节课时，可与朋友共享，具体使用规则以课程条款为准。',
    },
    {
      id: 'annual-membership',
      titleEn: 'ANNUAL MEMBERSHIP',
      titleZh: '年度家庭培训会员',
      priceEn: 'S$998／12 MONTHS',
      priceZh: 'S$998／12个月',
      descriptionEn: 'One designated member training session each month for the registered member only; non-transferable.',
      descriptionZh: '每月一次指定会员培训，仅限登记会员本人使用，不可转让。',
    },
    {
      id: 'private-home-coaching',
      titleEn: 'PRIVATE HOME COACHING',
      titleZh: '上门定制培训',
      priceEn: 'S$199／HOUR · MINIMUM 3 HOURS',
      priceZh: '每小时S$199 · 三小时起',
      minimumZh: '最低收费S$597',
      descriptionEn: 'Training built around your home, equipment, routines and standards.',
      descriptionZh: '根据您的家庭环境、设备、生活流程与标准进行针对性培训。',
    },
  ] satisfies TrainingOption[],
  termsEn: 'Course selection, membership sessions and booking arrangements are subject to the applicable programme terms.',
  termsZh: '课程选择、会员培训及预约安排，以相关课程条款为准。',
} as const;
