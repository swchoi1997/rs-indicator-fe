/**
 * tests/tier5-adversarial-design.test.ts
 *
 * Milestone 6 (Tier 5): Adversarial Visual Anti-Slop, Design System & Accessibility Hardening
 *
 * White-box empirical verification test harness executing against all components in `src/`.
 * Strictly challenges the 8 core visual invariants specified in DESIGN.md and PROJECT.md:
 * 1. Decorative Emoji & Flag Ban (☀️, 🌙, country flags, emoticons)
 * 2. Backdrop Blur & Glassmorphism Ban (backdrop-blur-*, backdrop-filter, blur())
 * 3. Resting Drop Shadow Ban (shadow-sm, shadow-md, shadow-lg, shadow-xl, shadow-2xl)
 * 4. Circular Tinted Icon Discs Ban (rounded-full + bg-[color] wrapping icons)
 * 5. Charting Area Gradient Ban (<linearGradient>, <radialGradient>, CSS linear-gradient)
 * 6. Micro-Labels Under 11px Audit (Tailwind text-[<11px], Recharts fontSize < 11)
 * 7. Broken Tailwind Utilities Audit (py-0.2, gap-y-0.2, non-standard fractions)
 * 8. Dark Mode Contrast Oracle & High-Luminance Pastel Block Scoping (WCAG AA >= 4.5:1)
 *
 * Execution:
 *   node --experimental-strip-types tests/tier5-adversarial-design.test.ts
 */

import fs from 'node:fs';
import path from 'node:path';

export interface ChallengerResult {
  name: string;
  passed: boolean;
  totalChecks: number;
  failures: string[];
  findings: string[];
  notes?: string;
}

const suiteResults: ChallengerResult[] = [];

// =========================================================================
// File Collection Utilities
// =========================================================================

function getAllSourceFiles(dir: string, extensions = ['.tsx', '.ts', '.css']): string[] {
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...getAllSourceFiles(fullPath, extensions));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }

  return results;
}

const srcDir = path.resolve(process.cwd(), 'src');
const allSourceFiles = getAllSourceFiles(srcDir);
const fileContentsMap = new Map<string, string>();

for (const file of allSourceFiles) {
  const relPath = path.relative(process.cwd(), file);
  fileContentsMap.set(relPath, fs.readFileSync(file, 'utf8'));
}

// Strip block and line comments to avoid false positives in docstrings
function stripComments(code: string): string {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
}

// =========================================================================
// Suite 1: Decorative Emoji & Country Flag Ban Audit
// =========================================================================
function challengeDecorativeEmojis(): ChallengerResult {
  const result: ChallengerResult = {
    name: '1. Decorative Emoji & Country Flag Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // Unicode emoji ranges:
  // - Regional indicator symbols (Flags): U+1F1E6 to U+1F1FF
  // - Miscellaneous Symbols & Pictographs: U+1F300 to U+1F5FF
  // - Emoticons: U+1F600 to U+1F64F
  // - Transport and Map: U+1F680 to U+1F6FF
  // - Supplemental Symbols: U+1F900 to U+1F9FF
  // - Miscellaneous Symbols (Weather, astronomical like ☀️ 🌙): U+2600 to U+26FF
  const emojiRegex = /[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1F5FF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}\u{1F900}-\u{1F9FF}\u{2600}-\u{26FF}]/u;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (emojiRegex.test(line)) {
        const match = line.match(emojiRegex);
        result.failures.push(`${relPath}:${i + 1} contains banned decorative emoji/flag "${match?.[0]}"`);
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 decorative emojis or country flags across all ${result.totalChecks} source files.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 2: Backdrop Blur & Glassmorphism Ban Audit
// =========================================================================
function challengeBackdropBlur(): ChallengerResult {
  const result: ChallengerResult = {
    name: '2. Backdrop Blur & Glassmorphism Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  const blurPattern = /backdrop-blur|backdrop-filter|filter:\s*blur\(/i;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (blurPattern.test(line)) {
        result.failures.push(`${relPath}:${i + 1} contains banned backdrop blur/glassmorphism`);
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 backdrop blur or glassmorphism occurrences across all ${result.totalChecks} source files.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 3: Resting Element Drop Shadow Ban Audit
// =========================================================================
function challengeRestingDropShadows(): ChallengerResult {
  const result: ChallengerResult = {
    name: '3. Resting Element Drop Shadow Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // Ban shadow-sm, shadow-md, shadow-lg, shadow-xl, shadow-2xl, bare shadow, or custom drop-shadows
  const forbiddenShadowClass = /\bshadow-(?:sm|md|lg|xl|2xl)\b/;
  const bareShadowClass = /(?<![-\w])shadow(?![-\w])/;
  const inlineShadow = /boxShadow:\s*['"](?!none\b)[^'"]+['"]/i;
  const cssShadow = /box-shadow:\s*(?!none(?:\s*!important)?\s*;)[^\s;]/i;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (forbiddenShadowClass.test(line)) {
        result.failures.push(`${relPath}:${i + 1} contains banned drop shadow class: ${line.trim()}`);
      }
      if (bareShadowClass.test(line) && !line.includes('shadow-flat') && !line.includes('shadow-none')) {
        result.failures.push(`${relPath}:${i + 1} contains unqualified drop shadow: ${line.trim()}`);
      }
      if (inlineShadow.test(line)) {
        result.failures.push(`${relPath}:${i + 1} contains inline non-flat boxShadow: ${line.trim()}`);
      }
      if (relPath.endsWith('.css') && cssShadow.test(line) && !line.includes('taste-skill-ignore')) {
        result.failures.push(`${relPath}:${i + 1} contains CSS box-shadow: ${line.trim()}`);
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 resting drop shadows (flat elevation / shadow-none enforced across all ${result.totalChecks} files).`
    : undefined;
  return result;
}

// =========================================================================
// Suite 4: Circular Tinted Icon Discs Ban Audit
// =========================================================================
function challengeCircularTintedDiscs(): ChallengerResult {
  const result: ChallengerResult = {
    name: '4. Circular Tinted Icon Discs Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // Specifically check auxiliary feedback and common components for legacy circular tinted wrappers around icons
  const feedbackFiles = [
    'src/components/common/EmptyState.tsx',
    'src/components/common/LoadingSpinner.tsx',
    'src/components/common/ErrorBoundary.tsx',
  ];

  for (const relPath of feedbackFiles) {
    result.totalChecks++;
    const content = fileContentsMap.get(relPath);
    if (!content) continue;

    // Check for circular tinted disc wrappers (e.g. rounded-full combined with tinted bg-)
    if (/rounded-full[^\n]*\bbg-(?:blue|emerald|purple|indigo|rose|amber|cyan)-\d+/i.test(content)) {
      result.failures.push(`${relPath} contains banned circular tinted icon disc (rounded-full + bg-[color]-*)`);
    }
    if (content.includes('bg-[#111111]/5') || content.includes('bg-white/10')) {
      result.failures.push(`${relPath} contains legacy tinted disc background "bg-[#111111]/5" or "bg-white/10"`);
    }
    if (content.includes('bg-rose-500/10')) {
      result.failures.push(`${relPath} contains legacy tinted disc background "bg-rose-500/10"`);
    }
  }

  // Also verify HomeDashboard.tsx does not have oversized 56px floating icon discs
  const homeDashboard = fileContentsMap.get('src/components/HomeDashboard.tsx');
  if (homeDashboard) {
    result.totalChecks++;
    if (homeDashboard.includes('w-14 h-14 rounded-full')) {
      result.failures.push('src/components/HomeDashboard.tsx contains legacy 56px floating circular icon discs');
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 circular tinted icon discs across auxiliary feedback and dashboard components.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 5: Charting Area Gradient Ban Audit
// =========================================================================
function challengeChartingAreaGradients(): ChallengerResult {
  const result: ChallengerResult = {
    name: '5. Charting Area Gradient Ban Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  const gradientTagPattern = /<linearGradient|<radialGradient/i;
  const gradientClassPattern = /\bbg-gradient-to-[trbl]\b/i;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (gradientTagPattern.test(line)) {
        result.failures.push(`${relPath}:${i + 1} contains banned SVG gradient element: ${line.trim()}`);
      }
      if (gradientClassPattern.test(line)) {
        result.failures.push(`${relPath}:${i + 1} contains banned CSS gradient class: ${line.trim()}`);
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 <linearGradient> or CSS gradient area fills across all ${result.totalChecks} source files.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 6: Micro-Labels Under 11px Audit (Adversarial Challenge)
// =========================================================================
function challengeMicroLabelsUnder11px(): ChallengerResult {
  const result: ChallengerResult = {
    name: '6. Micro-Labels Under 11px Audit (Legibility Floor)',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // Rule: DESIGN.md minimum caption is 12px; PROJECT.md bans micro-labels under 11px.
  // We scan for:
  // a) Tailwind classes: text-[<11px] (e.g. text-[7px], text-[8px], text-[9px], text-[10px])
  // b) Recharts/inline fontSize: < 11 (e.g. fontSize: 10, fontSize: 10.5)

  const microLabelTailwindRegex = /\btext-\[(?:[1-9]|10)px\]/g;
  const rechartsFontSizeRegex = /fontSize[:=]\s*(?:\{[^}]*?\b(?:[1-9]|10(?:\.[0-9]+)?)\b[^}]*?\}|\b(?:[1-9]|10(?:\.[0-9]+)?)\b)/g;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Check Tailwind micro-classes
      const twMatches = line.match(microLabelTailwindRegex);
      if (twMatches) {
        for (const match of twMatches) {
          const finding = `${relPath}:${i + 1} - Tailwind micro-label utility "${match}" in: ${line.trim().slice(0, 80)}`;
          result.failures.push(finding);
          result.findings.push(finding);
        }
      }

      // Check Recharts / SVG fontSize < 11
      const fontSizeMatches = line.match(rechartsFontSizeRegex);
      if (fontSizeMatches) {
        for (const match of fontSizeMatches) {
          const finding = `${relPath}:${i + 1} - Recharts/SVG inline micro-font "${match}" in: ${line.trim().slice(0, 80)}`;
          result.failures.push(finding);
          result.findings.push(finding);
        }
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `All labels adhere strictly to >= 11px minimum typography floor.`
    : `Found ${result.failures.length} micro-label violation(s) under 11px across the codebase.`;
  return result;
}

// =========================================================================
// Suite 7: Broken Tailwind Utilities Audit
// =========================================================================
function challengeBrokenTailwindUtilities(): ChallengerResult {
  const result: ChallengerResult = {
    name: '7. Broken Tailwind Utilities Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // Look for broken fractional classes like py-0.2, px-0.2, gap-y-0.2, p-0.2, etc.
  const brokenFractionRegex = /\b(?:py|px|p|m|mx|my|gap|gap-x|gap-y|h|w)-0\.[12346789]\b/g;

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const uncommented = stripComments(content);
    const lines = uncommented.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const matches = line.match(brokenFractionRegex);
      if (matches) {
        for (const match of matches) {
          result.failures.push(`${relPath}:${i + 1} contains broken Tailwind utility "${match}": ${line.trim()}`);
        }
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `Verified 0 broken non-standard fractional Tailwind classes (py-0.2, gap-y-0.2, etc.) across all files.`
    : undefined;
  return result;
}

// =========================================================================
// Suite 8: Dark Mode Contrast Oracle & Pastel Block Scoping Audit
// =========================================================================

// WCAG relative luminance & contrast ratio math
function hexToRgb(hex: string): [number, number, number] {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16);
  const g = parseInt(cleanHex.substring(2, 4), 16);
  const b = parseInt(cleanHex.substring(4, 6), 16);
  return [r, g, b];
}

function getRelativeLuminance(r: number, g: number, b: number): number {
  const sR = r / 255;
  const sG = g / 255;
  const sB = b / 255;

  const R = sR <= 0.04045 ? sR / 12.92 : Math.pow((sR + 0.055) / 1.055, 2.4);
  const G = sG <= 0.04045 ? sG / 12.92 : Math.pow((sG + 0.055) / 1.055, 2.4);
  const B = sB <= 0.04045 ? sB / 12.92 : Math.pow((sB + 0.055) / 1.055, 2.4);

  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function getContrastRatio(hex1: string, hex2: string): number {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  const l1 = getRelativeLuminance(r1, g1, b1);
  const l2 = getRelativeLuminance(r2, g2, b2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function challengeDarkModeContrastAndPastelScoping(): ChallengerResult {
  const result: ChallengerResult = {
    name: '8. Dark Mode Contrast Oracle & Pastel Block Scoping Audit',
    passed: true,
    totalChecks: 0,
    failures: [],
    findings: [],
  };

  // 1. Core design system palette tokens from DESIGN.md and src/index.css
  const palette = {
    canvasLight: '#ffffff',
    canvasDark: '#121212',
    inkLight: '#000000',
    inkDark: '#ededed',
    mutedLight: '#595959',
    mutedDark: '#a3a3a3',
    subtleLight: '#8c8c8c',
    subtleDark: '#737373',
    pastelLime: '#dceeb1',
    pastelLilac: '#c5b0f4',
    pastelCream: '#f4ecd6',
    pastelPink: '#efd4d4',
    pastelMint: '#c8e6cd',
    pastelCoral: '#f3c9b6',
    blockNavy: '#1f1d3d',
  };

  // Theoretical Contrast Invariant Checks
  // A. Light Canvas Body Text
  result.totalChecks++;
  const ratioInkLight = getContrastRatio(palette.inkLight, palette.canvasLight);
  if (ratioInkLight < 4.5) {
    result.failures.push(`Light canvas ink contrast fails WCAG AA: ${ratioInkLight.toFixed(2)}:1 < 4.5:1`);
  }

  // B. Dark Canvas Body Text
  result.totalChecks++;
  const ratioInkDark = getContrastRatio(palette.inkDark, palette.canvasDark);
  if (ratioInkDark < 4.5) {
    result.failures.push(`Dark canvas ink contrast fails WCAG AA: ${ratioInkDark.toFixed(2)}:1 < 4.5:1`);
  }

  // C. Muted text on Light & Dark
  result.totalChecks++;
  const ratioMutedLight = getContrastRatio(palette.mutedLight, palette.canvasLight);
  if (ratioMutedLight < 4.5) {
    result.failures.push(`Light canvas muted text fails WCAG AA: ${ratioMutedLight.toFixed(2)}:1 < 4.5:1`);
  }

  result.totalChecks++;
  const ratioMutedDark = getContrastRatio(palette.mutedDark, palette.canvasDark);
  if (ratioMutedDark < 4.5) {
    result.failures.push(`Dark canvas muted text fails WCAG AA: ${ratioMutedDark.toFixed(2)}:1 < 4.5:1`);
  }

  // D. Black text on all 6 Light Pastel Blocks (Theoretical check)
  const pastels = [
    { name: 'block-lime', hex: palette.pastelLime },
    { name: 'block-lilac', hex: palette.pastelLilac },
    { name: 'block-cream', hex: palette.pastelCream },
    { name: 'block-pink', hex: palette.pastelPink },
    { name: 'block-mint', hex: palette.pastelMint },
    { name: 'block-coral', hex: palette.pastelCoral },
  ];

  for (const p of pastels) {
    result.totalChecks++;
    const ratioBlack = getContrastRatio(palette.inkLight, p.hex);
    if (ratioBlack < 4.5) {
      result.failures.push(`Black text on ${p.name} fails WCAG AA: ${ratioBlack.toFixed(2)}:1 < 4.5:1`);
    }
  }

  // E. White text on Navy Block
  result.totalChecks++;
  const ratioNavy = getContrastRatio('#ffffff', palette.blockNavy);
  if (ratioNavy < 4.5) {
    result.failures.push(`White text on block-navy fails WCAG AA: ${ratioNavy.toFixed(2)}:1 < 4.5:1`);
  }

  // 2. White-Box Codebase Audit for Dark Mode Pastel Block Contrast Violations
  // In dark mode: --text-ink is #ededed.
  // If an element uses `bg-block-*` together with `text-ink` (or without .block-* scoping),
  // the text renders as #ededed over high-luminance pastels, resulting in catastrophic ~1.0:1 contrast!

  for (const [relPath, content] of fileContentsMap.entries()) {
    result.totalChecks++;
    const lines = content.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Defect Pattern: bg-block-(lime|cream|pink|mint|lilac|coral) combined with text-ink (or not scoping text-black)
      if (/bg-block-(?:lime|cream|pink|mint|lilac|coral)/.test(line)) {
        if (/\btext-ink\b/.test(line)) {
          const pastelMatch = line.match(/bg-block-(lime|cream|pink|mint|lilac|coral)/)?.[1];
          const pastelHex = pastels.find((p) => p.name === `block-${pastelMatch}`)?.hex || '#ffffff';
          const darkContrast = getContrastRatio(palette.inkDark, pastelHex);

          const finding = `${relPath}:${i + 1} - Dark mode contrast violation: bg-block-${pastelMatch} (${pastelHex}) paired with text-ink (${palette.inkDark}) yields ${darkContrast.toFixed(2)}:1 contrast (WCAG AA requires >= 4.5:1)`;
          result.failures.push(finding);
          result.findings.push(finding);
        }
      }

      // Defect Pattern: regular text elements styled with `text-subtle` (#8c8c8c in light, #737373 in dark)
      // Check for <span ... text-subtle> or <p ... text-subtle> (failing 4.5:1 for body/normal text)
      if (/<(?:span|p|div)[^>]*\btext-subtle\b[^>]*>/i.test(line)) {
        const lightRatio = getContrastRatio(palette.subtleLight, palette.canvasLight);
        const darkRatio = getContrastRatio(palette.subtleDark, palette.canvasDark);
        if (lightRatio < 4.5 || darkRatio < 4.5) {
          const finding = `${relPath}:${i + 1} - text-subtle on text element fails WCAG AA 4.5:1 (Light: ${lightRatio.toFixed(2)}:1, Dark: ${darkRatio.toFixed(2)}:1): ${line.trim().slice(0, 80)}`;
          result.failures.push(finding);
          result.findings.push(finding);
        }
      }
    }
  }

  result.passed = result.failures.length === 0;
  result.notes = result.passed
    ? `All contrast ratios strictly satisfy WCAG AA >= 4.5:1 across both light and dark modes.`
    : `Detected ${result.failures.length} dark/light mode contrast defect(s) violating WCAG AA 4.5:1.`;
  return result;
}

// =========================================================================
// Runner & Reporter Execution
// =========================================================================
export async function runTier5AdversarialSuite(): Promise<{
  passed: boolean;
  totalChecks: number;
  totalFailures: number;
  results: ChallengerResult[];
}> {
  suiteResults.length = 0;

  suiteResults.push(challengeDecorativeEmojis());
  suiteResults.push(challengeBackdropBlur());
  suiteResults.push(challengeRestingDropShadows());
  suiteResults.push(challengeCircularTintedDiscs());
  suiteResults.push(challengeChartingAreaGradients());
  suiteResults.push(challengeMicroLabelsUnder11px());
  suiteResults.push(challengeBrokenTailwindUtilities());
  suiteResults.push(challengeDarkModeContrastAndPastelScoping());

  let totalChecks = 0;
  let totalFailures = 0;
  let allPassed = true;

  console.log('===================================================================');
  console.log('  Milestone 6 (Tier 5): Adversarial Design & Accessibility Hardening');
  console.log('  Empirical Challenger White-Box Verification Test Harness');
  console.log('===================================================================\n');

  for (const suite of suiteResults) {
    totalChecks += suite.totalChecks;
    if (suite.passed) {
      console.log(`✓ [PASS] [${suite.name}] (${suite.totalChecks} checks)`);
      if (suite.notes) {
        console.log(`         Note: ${suite.notes}`);
      }
    } else {
      allPassed = false;
      totalFailures += suite.failures.length;
      console.log(`✗ [FAIL] [${suite.name}] (${suite.totalChecks} checks, ${suite.failures.length} violations)`);
      for (const f of suite.failures.slice(0, 10)) {
        console.log(`         Violation: ${f}`);
      }
      if (suite.failures.length > 10) {
        console.log(`         ... and ${suite.failures.length - 10} more violation(s) (see handoff.md)`);
      }
    }
  }

  console.log('\n-------------------------------------------------------------------');
  console.log(`Total Challenger Suites:      ${suiteResults.length}`);
  console.log(`Total Adversarial Checks:     ${totalChecks}`);
  console.log(`Total Violations Found:       ${totalFailures}`);
  console.log(`Challenger Final Verdict:     ${allPassed ? 'NO_GAPS' : 'GAPS_FOUND'}`);
  console.log('-------------------------------------------------------------------\n');

  return {
    passed: allPassed,
    totalChecks,
    totalFailures,
    results: suiteResults,
  };
}

// Direct execution entrypoint
const isDirectExecution = process.argv[1]?.includes('tier5-adversarial-design.test.ts');
if (isDirectExecution) {
  runTier5AdversarialSuite().then((summary) => {
    // If running in strict exit mode (default for adversarial harness), exit with 1 on failures
    if (!summary.passed && !process.argv.includes('--no-exit-code')) {
      process.exit(1);
    }
  }).catch((err) => {
    console.error('Fatal challenger harness error:', err);
    process.exit(1);
  });
}
