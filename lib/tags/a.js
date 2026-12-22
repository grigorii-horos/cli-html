import { stripVTControlCharacters } from 'node:util';

import supportsHyperlinks from "supports-hyperlinks";

import inlineTag from '../tag-helpers/inline-tag.js';
import { getAttribute } from '../utilities.js';
import { getAttr } from '../core/attr.js';
import { applyColor, applyThemeColor } from '../core/color.js';

const LINK_SCHEME = /^(?:(?:file|https?|ftps?|sftp|ssh|dav|git):\/\/|(?:mailto|tel):)/i;
const ANY_SCHEME = /^[a-z][\d+.a-z-]*:/i;

/**
 * Split a link target into what can be opened and what is worth showing.
 * Relative paths are shown but not linked (a terminal cannot resolve them);
 * in-page anchors and other schemes (javascript:, data:) are ignored.
 * @param {string | null} rawHref - href attribute
 * @returns {{url: string | null, label: string | null}} - Hyperlink target and visible target
 */
const parseHref = (rawHref) => {
  // Browsers ignore line breaks and tabs inside URLs
  const href = rawHref?.replaceAll(/[\t\n]/g, '').trim();
  if (!href) return { url: null, label: null };
  if (LINK_SCHEME.test(href)) return { url: href, label: href };
  const isRelative = !href.startsWith('#') && !ANY_SCHEME.test(href);
  return { url: null, label: isRelative ? href : null };
};

// Plain OSC 8 hyperlink. Not ansiEscapes.link(): inside tmux it wraps the
// sequence in a DCS passthrough that wrap-ansi cannot parse (mangled text on
// wrapped lines), and tmux >= 3.4 forwards plain OSC 8 natively anyway.
// OSC 8 only allows printable ASCII in the URL, so the rest is percent-encoded.
const hyperlink = (text, url) => {
  const encodedUrl = url.toWellFormed().replaceAll(/[^!-~]+/g, (part) => encodeURIComponent(part));
  return `\u{1B}]8;;${encodedUrl}\u{07}${text}\u{1B}]8;;\u{07}`;
};

export const a = inlineTag((value, tag, context) => {
  const rawTitle = getAttribute(tag, 'title', null);
  const theme = context.theme.a || {};

  const { url, label } = parseHref(getAttribute(tag, 'href', null));

  const linkText = applyThemeColor(getAttr(tag, 'color'), context.theme.a?.color, value);

  // Check if we should show href
  // Supports: true/false/'auto'
  // auto: show href only if terminal doesn't support hyperlinks
  const hrefEnabledValue = getAttr(tag, 'href.enabled') ?? theme.href?.enabled;

  let showHref;
  switch (hrefEnabledValue) {
  case true:
  case 'true': {
    showHref = true;

  break;
  }
  case false:
  case 'false': {
    showHref = false;

  break;
  }
  case 'auto': {
    showHref = !supportsHyperlinks.stdout;

  break;
  }
  default: {
    showHref = false; // default
  }
  }

  // Check if we should show title
  const showTitleRaw = getAttr(tag, 'title.enabled');
  const showTitle = showTitleRaw !== null
    ? showTitleRaw === 'true'
    : theme.title?.enabled === true;

  // Only create hyperlink if we're NOT showing href explicitly (to avoid duplication)
  const useHyperlink = supportsHyperlinks.stdout && url && !showHref;
  const linkValue = useHyperlink ? hyperlink(linkText, url) : linkText;

  let result = linkValue;

  // Add href if requested (only if hyperlink is not used), unless the text already is the URL
  if (showHref && label && label !== stripVTControlCharacters(value ?? '')) {
    const hrefColor = getAttr(tag, 'href.color') ?? theme.href?.color;
    const styledHref = applyColor(hrefColor, ` [${label}]`);
    result += styledHref;
  }

  // Add title if requested
  if (showTitle && rawTitle) {
    const titleColor = getAttr(tag, 'title.color') ?? theme.title?.color;
    const titlePrefix = getAttr(tag, 'title.prefix.marker') ?? theme.title?.prefix?.marker;
    const titleSuffix = getAttr(tag, 'title.suffix.marker') ?? theme.title?.suffix?.marker;

    // Support for separate prefix/suffix colors
    const titlePrefixColor = getAttr(tag, 'title.prefix.color') ?? theme.title?.prefix?.color ?? titleColor;
    const titleSuffixColor = getAttr(tag, 'title.suffix.color') ?? theme.title?.suffix?.color ?? titleColor;

    const styledPrefix = applyColor(titlePrefixColor, titlePrefix);
    const styledTitle = applyColor(titleColor, rawTitle);
    const styledSuffix = applyColor(titleSuffixColor, titleSuffix);

    result += `${styledPrefix}${styledTitle}${styledSuffix}`;
  }

  // Add external link indicator if requested
  const isExternal = /^https?:/i.test(url ?? '');
  const externalEnabledRaw = getAttr(tag, 'external.enabled');
  const showExternalIndicator = externalEnabledRaw !== null
    ? externalEnabledRaw === 'true'
    : theme.external?.enabled === true;

  if (showExternalIndicator && isExternal) {
    const externalIndicatorMarker = getAttr(tag, 'external.marker') ?? theme.external?.marker;
    const externalIndicatorColor = getAttr(tag, 'external.color') ?? theme.external?.color;
    const externalIndicatorPosition = getAttr(tag, 'external.position') ?? theme.external?.position;
    const externalIndicatorSpacing = getAttr(tag, 'external.spacing') ?? theme.external?.spacing;

    const styledIndicator = applyColor(externalIndicatorColor, externalIndicatorMarker);

    result = externalIndicatorPosition === 'before' ? `${styledIndicator}${externalIndicatorSpacing}${result}` : `${result}${externalIndicatorSpacing}${styledIndicator}`;
  }

  return result;
});
