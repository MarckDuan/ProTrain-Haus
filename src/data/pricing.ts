export const pricingPlans = [
  {
    nameEn: 'Single Class',
    nameZh: '单节课程',
    price: 'S$158',
    descriptionEn: 'Try one class or focus on one specific household need.',
    descriptionZh: '体验一节课程，或针对一项具体家庭需求进行学习。',
    featured: false,
  },
  {
    nameEn: '4-Class Series',
    nameZh: '四节系列课程',
    price: 'S$568',
    descriptionEn: 'Follow a structured learning sequence across four classes.',
    descriptionZh: '按照清晰的学习顺序完成四节系统课程。',
    featured: false,
  },
  {
    nameEn: 'Private Home Coaching',
    nameZh: '上门定制培训',
    price: 'S$199/hour',
    descriptionEn: 'Training at your home, with a minimum booking of three hours.',
    descriptionZh: '在您的家中培训，每次至少预约三小时。',
    featured: false,
  },
  {
    nameEn: 'Annual Membership',
    nameZh: '年度会员',
    price: 'S$998/year',
    descriptionEn: 'One member training session each month for twelve months.',
    descriptionZh: '连续十二个月，每月安排一次会员培训。',
    featured: true,
  },
] as const;
