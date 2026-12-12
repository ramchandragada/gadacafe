const labels = {
  'milk-single-double': ['Single', 'Double'],
  'bun-broon-slice-bread-plain': ['Bun', 'Broon', 'Slice bread'],
  'kheema-par-edu': ['Chicken', 'Mutton'],
  'irani-shekanjabeen': ['Regular', 'Large'],
  'irani-fresh-lime': ['Regular', 'Large'],
  'rose-sharbat-soda': ['Regular', 'Large'],
  'packaged-water': ['Small', 'Large']
};
export const portions = item => item.price.split('/').map((value, index) => ({
  label: labels[item.id]?.[index] || '', price: Number(value)
}));
