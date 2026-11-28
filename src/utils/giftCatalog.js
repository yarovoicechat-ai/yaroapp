export const giftCategories = categories => {
  const byName = new Map();
  (Array.isArray(categories) ? categories : []).forEach(category => {
    if (category?.name && category.isActive !== false) byName.set(category.name.trim().toLowerCase(), category);
  });
  const popular = byName.get('popular') || { name: 'Popular', slug: 'popular', icon: '⭐' };
  byName.delete('popular'); byName.delete('all');

  const pkCategory = byName.get('pk') || { name: 'PK', slug: 'pk', icon: '⚔️' };
  byName.delete('pk');

  return [
    { ...popular, icon: popular.icon || 'star' },
    { ...pkCategory, name: 'PK', slug: 'pk', icon: '⚔️' },
    ...byName.values(),
  ];
};
export const giftMatchesCategory = (gift, category) => {
  const requested = String(category || 'all').trim().toLowerCase();
  if (requested === 'all' || requested === 'popular') return true;
  if (requested === 'pk') {
    const catName = String(gift.categoryId?.name || gift.category || '').trim().toLowerCase();
    const giftName = String(gift.name || '').trim().toLowerCase();
    return catName === 'pk' || gift.isPk === true || gift.pkOnly === true || giftName.includes('pk') || (Array.isArray(gift.tags) && gift.tags.some(t => String(t).toLowerCase().includes('pk')));
  }
  const name = String(gift.categoryId?.name || gift.category || '').trim().toLowerCase();
  return name === requested || (requested === 'popular' && gift.isHot === true);
};
