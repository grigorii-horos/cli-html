// Merging a theme with config.yaml is repeated for every render call, so
// library users that render many small documents reuse the merged theme.
const MAX_THEMES = 50;
const themeCache = new Map();

/**
 * Generate a cache key from theme configuration
 * @param {object} customTheme - Custom theme configuration
 * @returns {string | null} - Cache key, or null when the theme cannot be cached
 */
const generateCacheKey = (customTheme) => {
  if (!customTheme) return '__default__';

  try {
    let hasFunction = false;
    const key = JSON.stringify(customTheme, (_key, value) => {
      if (typeof value === 'function') hasFunction = true;
      return value;
    });
    // JSON.stringify drops functions, so themes with color functions can't be
    // told apart by key - skip caching for them
    return hasFunction ? null : key;
  } catch {
    // If serialization fails, skip caching
    return null;
  }
};

/**
 * Get cached theme or generate and cache a new one
 * @param {object} customTheme - Custom theme configuration
 * @param {(customTheme: object) => object} generator - Function to generate theme (getTheme)
 * @returns {object} - Parsed theme
 */
export const getCachedTheme = (customTheme, generator) => {
  const key = generateCacheKey(customTheme);

  if (key === null) {
    return generator(customTheme);
  }

  if (!themeCache.has(key)) {
    themeCache.set(key, generator(customTheme));

    // Drop the oldest theme when the cache is full
    if (themeCache.size > MAX_THEMES) {
      themeCache.delete(themeCache.keys().next().value);
    }
  }

  return themeCache.get(key);
};
