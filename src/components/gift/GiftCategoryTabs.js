import React from 'react';
import {
  ScrollView,
  TouchableOpacity,
  Text,
  StyleSheet,
  View,
} from 'react-native';

export default function GiftCategoryTabs({
  categories = [],
  activeCategory,
  onSelectCategory,
}) {
  return (
    <View style={styles.wrapper}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {categories.map((cat) => {
          const isActive =
            activeCategory?.toLowerCase() === cat.name?.toLowerCase() ||
            activeCategory?.toLowerCase() === cat.slug?.toLowerCase();

          return (
            <TouchableOpacity
              key={cat.id || cat._id || cat.slug || cat.name}
              style={styles.tabButton}
              onPress={() => onSelectCategory(cat.name)}
              activeOpacity={0.75}
            >
              <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                {String(cat.slug || cat.name).toLowerCase() === 'popular' ? 'Popular' : cat.name}
              </Text>
              {isActive ? <View style={styles.activeIndicator} /> : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(124, 58, 237, 0.12)',
    paddingTop: 6,
    paddingBottom: 2,
    backgroundColor: '#F3ECF9',
  },
  scrollContent: {
    paddingHorizontal: 14,
    gap: 18,
    alignItems: 'center',
  },
  tabButton: {
    paddingBottom: 8,
    alignItems: 'center',
    position: 'relative',
  },
  tabText: {
    color: '#6B7280',
    fontSize: 13.5,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#111827',
    fontWeight: '800',
  },
  activeIndicator: {
    position: 'absolute',
    bottom: 0,
    width: 24,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#7C3AED',
  },
});
