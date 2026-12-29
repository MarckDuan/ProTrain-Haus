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
      descriptionEn: 'One selected class. No additional package expiry.',
      descriptionZh: '单节课程按所选场次上课，无额外课包有效期。',
    },
    {
      id: 'four-class-series',
      titleEn: '4-CLASS SERIES',
      titleZh: '四节系列课程',
      priceEn: 'S$568',
      descriptionEn: 'Four credits valid for three months from purchase. Share with friends on eligible classes.',
      descriptionZh: '购买起三个月内有效，四节课时可与朋友共享，适用于指定课程。',
    },
    {
      id: 'annual-membership',
      titleEn: 'ANNUAL MEMBERSHIP',
      titleZh: '年度家庭培训会员',
      priceEn: 'S$998／12 MONTHS',
      priceZh: 'S$998／12个月',
      descriptionEn: '12 credits in one year, one added monthly. Up to four rollovers. Only helpers with the same employer may share accrued credits. No borrowing from future months.',
      descriptionZh: '一年12节，每月新增1节，全年最多顺延4次。仅限同一雇主名下的女佣共享已累计课时，不能预支。',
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
  termsEn: 'Cancel at least one day ahead. One reschedule per booking. A seat may be transferred under the original terms. Membership ownership stays with the buyer. No routine refunds. Statutory rights are unaffected.',
  termsZh: '取消预约须至少提前一天，每个预约仅可改期一次。名额可转让，承接雇主须遵守原购买条款，年会归属不变。常规不退款，法定权利不受影响。',
} as const;
