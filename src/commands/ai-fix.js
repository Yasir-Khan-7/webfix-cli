import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs';
import path from 'path';
import { callConnectedLLM } from '../utils/llm-connector.js';
import { BrowserConnection } from '../utils/browser-connection.js';
import { launchBrowser } from '../utils/browser-launcher.js';
import { getConfig } from '../utils/config.js';

export async function runAIFix(url, options, connection) {
  console.log(chalk.cyan(`\n🔧 AI Fix Generator: ${url}\n`));
  console.log(chalk.blueBright(`Using: ${connection.name} (${connection.model || 'default'})\n`));
  
  const projectPath = path.resolve(options.project || '.');
  
  // Step 1: Scan the page
  const scanSpinner = ora('Scanning page for issues...').start();
  
  let pageData;
  try {
    const browser = await launchBrowser();
    const browserConnection = new BrowserConnection();
    await browserConnection.connect(browser.port);
    
    const { Page, Runtime, DOM, Network, Performance } = browserConnection.client;
    await Page.enable();
    await Network.enable();
    await DOM.enable();
    await Performance.enable();
    
    await Page.navigate({ url });
    await Page.loadEventFired();
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    pageData = await capturePageData(browserConnection.client, url);
    browserConnection.disconnect();
    
    scanSpinner.succeed('Page scanned');
  } catch (error) {
    scanSpinner.fail(`Scan error: ${error.message}`);
    return;
  }
  
  // Step 2: Get AI to generate fixes
  const aiSpinner = ora(`Generating fixes with ${connection.name}...`).start();
  
  let aiResponse;
  try {
    const prompt = buildFixPrompt(url, pageData);
    aiResponse = await callConnectedLLM(prompt, { maxTokens: 4000 });
    aiSpinner.succeed('Fixes generated');
  } catch (error) {
    aiSpinner.fail(`AI error: ${error.message}`);
    // Generate basic fixes without AI
    aiResponse = generateBasicFixes(pageData);
  }
  
  // Step 3: Display results
  console.log(chalk.cyan('\n' + '═'.repeat(60)));
  console.log(chalk.bold.white('\n🔧 GENERATED FIXES\n'));
  console.log(chalk.cyan('─'.repeat(60)));
  console.log(aiResponse);
  console.log(chalk.cyan('\n' + '─'.repeat(60)));
  
  // Step 4: Save findings
  const findings = generateFixFindings(url, pageData, aiResponse, connection, projectPath);
  const findingsPath = path.join(projectPath, 'findings.md');
  fs.writeFileSync(findingsPath, findings);
  
  console.log(chalk.green('\n✅ Fixes saved to: ') + chalk.cyan(findingsPath));
  console.log(chalk.blueBright('   Copy the code fixes from findings.md to your project.\n'));
  
  // Show quick summary
  console.log(chalk.cyan('📋 Quick Actions:'));
  console.log(chalk.white('   1. Open findings.md in any editor'));
  console.log(chalk.white('   2. Copy the code fixes to your HTML files'));
  console.log(chalk.white('   3. Run webfix scan to verify fixes\n'));
}

async function capturePageData(client, url) {
  const { Runtime, Performance } = client;
  
  const { result: metaResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      title: document.title,
      titleLength: document.title.length,
      description: document.querySelector('meta[name="description"]')?.content || null,
      descriptionLength: document.querySelector('meta[name="description"]')?.content?.length || 0,
      canonical: document.querySelector('link[rel="canonical"]')?.href || null,
      viewport: document.querySelector('meta[name="viewport"]')?.content || null,
      lang: document.documentElement.lang || null,
      ogTitle: document.querySelector('meta[property="og:title"]')?.content || null,
      ogImage: document.querySelector('meta[property="og:image"]')?.content || null
    })`,
    returnByValue: true
  });
  
  const { result: structureResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      h1Count: document.querySelectorAll('h1').length,
      h2Count: document.querySelectorAll('h2').length,
      imgCount: document.querySelectorAll('img').length,
      imgWithoutAlt: document.querySelectorAll('img:not([alt])').length,
      linkCount: document.querySelectorAll('a').length,
      formCount: document.querySelectorAll('form').length,
      buttonCount: document.querySelectorAll('button').length,
      inputsWithoutLabel: document.querySelectorAll('input:not([aria-label]):not([id])').length,
      hasNav: !!document.querySelector('nav'),
      hasMain: !!document.querySelector('main'),
      hasFooter: !!document.querySelector('footer')
    })`,
    returnByValue: true
  });
  
  const { result: resourceResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      scripts: document.querySelectorAll('script').length,
      inlineScripts: document.querySelectorAll('script:not([src])').length,
      stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
      inlineStyles: document.querySelectorAll('style').length,
      hasDoctype: document.doctype !== null
    })`,
    returnByValue: true
  });
  
  const { metrics } = await Performance.getMetrics();
  const perfMetrics = {};
  metrics.forEach(m => { perfMetrics[m.name] = m.value; });
  
  return {
    url,
    meta: JSON.parse(metaResult.value || '{}'),
    structure: JSON.parse(structureResult.value || '{}'),
    resources: JSON.parse(resourceResult.value || '{}'),
    performance: perfMetrics
  };
}

function buildFixPrompt(url, pageData) {
  return `You are an expert web developer. Generate specific, copy-paste ready code fixes for this webpage.

**URL:** ${url}

**CURRENT STATE:**

Meta Tags:
- Title: "${pageData.meta.title || 'MISSING'}" (${pageData.meta.titleLength || 0} chars)
- Description: "${pageData.meta.description || 'MISSING'}"
- Canonical: ${pageData.meta.canonical || 'MISSING'}
- Language: ${pageData.meta.lang || 'MISSING'}
- OG Title: ${pageData.meta.ogTitle || 'MISSING'}
- OG Image: ${pageData.meta.ogImage || 'MISSING'}

Page Structure:
- H1 Count: ${pageData.structure.h1Count}
- Images without alt: ${pageData.structure.imgWithoutAlt}
- Has nav: ${pageData.structure.hasNav}
- Has main: ${pageData.structure.hasMain}

**GENERATE FIXES:**

For each issue found, provide:

1. **Issue Title** 
2. **Severity**: Critical / Warning / Info
3. **Why It Matters**: Brief impact explanation
4. **Code Fix**: Ready-to-copy HTML code

Format each fix like this:

---

### Fix 1: [Issue Title]
**Severity:** Critical  
**Impact:** [Why this matters]

**Add this code:**
\`\`\`html
[exact code to add]
\`\`\`

**Where to add:** [location in HTML]

---

Provide fixes for ALL issues found. Be specific and practical.`;
}

function generateBasicFixes(pageData) {
  const fixes = [];
  
  if (!pageData.meta.description) {
    fixes.push(`### Fix 1: Add Meta Description
**Severity:** Critical  
**Impact:** Missing description hurts SEO and click-through rates

**Add this code:**
\`\`\`html
<meta name="description" content="Your page description here. Make it compelling and 150-160 characters.">
\`\`\`

**Where to add:** Inside the \`<head>\` section`);
  }
  
  if (!pageData.meta.canonical) {
    fixes.push(`### Fix: Add Canonical URL
**Severity:** Warning  
**Impact:** Prevents duplicate content issues

**Add this code:**
\`\`\`html
<link rel="canonical" href="${pageData.url}">
\`\`\`

**Where to add:** Inside the \`<head>\` section`);
  }
  
  if (!pageData.meta.lang) {
    fixes.push(`### Fix: Add Language Attribute
**Severity:** Critical  
**Impact:** Required for accessibility and SEO

**Change this:**
\`\`\`html
<html lang="en">
\`\`\`

**Where:** The opening \`<html>\` tag`);
  }
  
  if (!pageData.meta.ogTitle) {
    fixes.push(`### Fix: Add Open Graph Tags
**Severity:** Warning  
**Impact:** Improves social media sharing

**Add this code:**
\`\`\`html
<meta property="og:title" content="Your Page Title">
<meta property="og:description" content="Your description">
<meta property="og:image" content="https://yoursite.com/image.jpg">
<meta property="og:url" content="${pageData.url}">
<meta property="og:type" content="website">
\`\`\`

**Where to add:** Inside the \`<head>\` section`);
  }
  
  if (!pageData.structure.hasNav) {
    fixes.push(`### Fix: Add Navigation Landmark
**Severity:** Warning  
**Impact:** Helps screen readers and improves structure

**Add this code:**
\`\`\`html
<nav aria-label="Main navigation">
  <ul>
    <li><a href="/">Home</a></li>
    <li><a href="/about">About</a></li>
  </ul>
</nav>
\`\`\`

**Where to add:** Wrap your navigation links`);
  }
  
  if (!pageData.structure.hasMain) {
    fixes.push(`### Fix: Add Main Content Landmark
**Severity:** Warning  
**Impact:** Required for accessibility

**Add this code:**
\`\`\`html
<main>
  <!-- Your main content here -->
</main>
\`\`\`

**Where to add:** Wrap your main page content`);
  }
  
  return fixes.length > 0 ? fixes.join('\n\n---\n\n') : '✅ No critical issues found!';
}

function generateFixFindings(url, pageData, aiResponse, connection, projectPath) {
  return `# WebFix AI - Fix Instructions

**URL:** ${url}  
**Date:** ${new Date().toISOString()}  
**AI Model:** ${connection.model || connection.name}  
**Project:** ${projectPath}

---

## Generated Fixes

${aiResponse}

---

## How to Apply

1. **Open your HTML file** in any editor
2. **Copy each code fix** from above
3. **Paste in the specified location**
4. **Save and test** your changes

## Verify Fixes

After applying fixes, run:
\`\`\`bash
webfix scan ${url}
\`\`\`

---

## Current Page Data

### Meta Tags
\`\`\`json
${JSON.stringify(pageData.meta, null, 2)}
\`\`\`

### Structure
\`\`\`json
${JSON.stringify(pageData.structure, null, 2)}
\`\`\`

---

*Generated by WebFix AI*
`;
}
