import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs';
import { callConnectedLLM } from '../utils/llm-connector.js';
import { BrowserConnection } from '../utils/browser-connection.js';
import { launchBrowser } from '../utils/browser-launcher.js';
import { getConfig } from '../utils/config.js';

const AUDIT_CATEGORIES = ['seo', 'performance', 'accessibility', 'security', 'ux', 'code'];

export async function runAIAudit(url, options, connection) {
  console.log(chalk.cyan(`\n🔬 Deep AI Audit: ${url}\n`));
  console.log(chalk.blueBright(`Using: ${connection.name} (${connection.model || 'default'})`));
  console.log(chalk.blueBright(`Depth: ${options.depth || 'standard'}\n`));
  
  // Step 1: Capture page data
  const browserSpinner = ora('Capturing page data...').start();
  
  let pageData;
  try {
    const browser = await launchBrowser();
    const browserConnection = new BrowserConnection();
    await browserConnection.connect(browser.port);
    
    const { Page, Runtime, DOM, Network, Performance } = browserConnection.client;
    await Page.enable();
    await Network.enable();
    await Performance.enable();
    await DOM.enable();
    
    await Page.navigate({ url });
    await Page.loadEventFired();
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    pageData = await captureAuditData(browserConnection.client, url);
    browserConnection.disconnect();
    
    browserSpinner.succeed('Page data captured');
  } catch (error) {
    browserSpinner.fail(`Browser error: ${error.message}`);
    return;
  }
  
  // Step 2: Run AI audit
  const aiSpinner = ora(`Running AI audit with ${connection.name}...`).start();
  
  let aiAnalysis;
  try {
    const prompt = buildAuditPrompt(url, pageData, options.depth || 'standard');
    aiAnalysis = await callConnectedLLM(prompt, { maxTokens: 4000 });
    aiSpinner.succeed('AI audit complete');
  } catch (error) {
    aiSpinner.fail(`AI error: ${error.message}`);
    aiAnalysis = null;
  }
  
  // Step 3: Generate and display report
  console.log(chalk.cyan('\n' + '═'.repeat(60)));
  console.log(chalk.bold.white('\n📋 AUDIT RESULTS\n'));
  
  if (aiAnalysis) {
    console.log(aiAnalysis);
  } else {
    // Fallback to basic analysis
    displayBasicAudit(pageData);
  }
  
  console.log(chalk.cyan('\n' + '─'.repeat(60)));
  
  // Step 4: Save findings
  const findings = generateAuditFindings(url, pageData, aiAnalysis, connection);
  fs.writeFileSync('findings.md', findings);
  
  // Also save JSON for programmatic use
  const jsonReport = {
    url,
    timestamp: new Date().toISOString(),
    model: connection.model || connection.name,
    pageData,
    aiAnalysis
  };
  fs.writeFileSync('findings.json', JSON.stringify(jsonReport, null, 2));
  
  console.log(chalk.green('\n✅ Audit saved to: ') + chalk.cyan('findings.md'));
  console.log(chalk.blueBright('   JSON data: findings.json'));
  console.log(chalk.blueBright('   Use these files anywhere - Cursor, VS Code, GitHub, etc.\n'));
}

function displayBasicAudit(pageData) {
  // Calculate basic scores
  const scores = calculateScores(pageData);
  const overallScore = Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / Object.keys(scores).length);
  
  const scoreColor = overallScore >= 80 ? 'green' : overallScore >= 50 ? 'yellow' : 'red';
  console.log(chalk.white('Overall Score: ') + chalk[scoreColor].bold(`${overallScore}/100`));
  console.log(chalk.cyan('─'.repeat(60)));
  
  const categories = {
    seo: { name: 'SEO', icon: '🔍' },
    performance: { name: 'Performance', icon: '⚡' },
    accessibility: { name: 'Accessibility', icon: '♿' },
    security: { name: 'Security', icon: '🔒' },
    ux: { name: 'UX', icon: '👤' },
    code: { name: 'Code Quality', icon: '📝' }
  };
  
  for (const [key, info] of Object.entries(categories)) {
    const score = scores[key] || 0;
    const color = score >= 80 ? 'green' : score >= 50 ? 'yellow' : 'red';
    const bar = '█'.repeat(Math.floor(score / 10)) + '░'.repeat(10 - Math.floor(score / 10));
    console.log(`${info.icon} ${info.name.padEnd(15)} ${chalk[color](bar)} ${score}/100`);
  }
}

function calculateScores(pageData) {
  const scores = {};
  
  // SEO Score
  let seoScore = 100;
  if (!pageData.meta.title) seoScore -= 25;
  else if (pageData.meta.titleLength < 30 || pageData.meta.titleLength > 60) seoScore -= 10;
  if (!pageData.meta.description) seoScore -= 20;
  if (!pageData.meta.canonical) seoScore -= 10;
  if (!pageData.meta.lang) seoScore -= 10;
  if (pageData.structure.h1Count !== 1) seoScore -= 15;
  if (!pageData.meta.ogTitle) seoScore -= 5;
  scores.seo = Math.max(0, seoScore);
  
  // Performance Score
  let perfScore = 100;
  if (pageData.performance.Nodes > 1500) perfScore -= 20;
  else if (pageData.performance.Nodes > 800) perfScore -= 10;
  if (pageData.resources.inlineScripts > 5) perfScore -= 15;
  if (pageData.resources.scripts > 15) perfScore -= 10;
  scores.performance = Math.max(0, perfScore);
  
  // Accessibility Score
  let a11yScore = 100;
  if (!pageData.meta.lang) a11yScore -= 20;
  if (pageData.structure.imgWithoutAlt > 0) a11yScore -= Math.min(30, pageData.structure.imgWithoutAlt * 5);
  if (!pageData.structure.hasNav) a11yScore -= 10;
  if (!pageData.structure.hasMain) a11yScore -= 10;
  scores.accessibility = Math.max(0, a11yScore);
  
  // Security Score
  let secScore = 100;
  if (pageData.resources.inlineScripts > 3) secScore -= 15;
  if (pageData.resources.iframes > 2) secScore -= 10;
  scores.security = Math.max(0, secScore);
  
  // UX Score
  let uxScore = 100;
  if (!pageData.structure.hasNav) uxScore -= 20;
  if (!pageData.structure.hasMain) uxScore -= 15;
  if (!pageData.structure.hasFooter) uxScore -= 10;
  scores.ux = Math.max(0, uxScore);
  
  // Code Quality Score
  let codeScore = 100;
  if (!pageData.resources.hasDoctype) codeScore -= 20;
  if (pageData.resources.inlineStyles > 3) codeScore -= 15;
  scores.code = Math.max(0, codeScore);
  
  return scores;
}

function generateAuditFindings(url, pageData, aiAnalysis, connection) {
  const scores = calculateScores(pageData);
  const overallScore = Math.round(Object.values(scores).reduce((a, b) => a + b, 0) / Object.keys(scores).length);
  
  return `# WebFix AI - Audit Findings

**URL:** ${url}  
**Date:** ${new Date().toISOString()}  
**AI Model:** ${connection.model || connection.name}  
**Overall Score:** ${overallScore}/100

---

## Category Scores

| Category | Score | Status |
|----------|-------|--------|
| 🔍 SEO | ${scores.seo}/100 | ${scores.seo >= 80 ? '✅ Good' : scores.seo >= 50 ? '⚠️ Needs Work' : '❌ Poor'} |
| ⚡ Performance | ${scores.performance}/100 | ${scores.performance >= 80 ? '✅ Good' : '⚠️ Needs Work'} |
| ♿ Accessibility | ${scores.accessibility}/100 | ${scores.accessibility >= 80 ? '✅ Good' : '⚠️ Needs Work'} |
| 🔒 Security | ${scores.security}/100 | ${scores.security >= 80 ? '✅ Good' : '⚠️ Needs Work'} |
| 👤 UX | ${scores.ux}/100 | ${scores.ux >= 80 ? '✅ Good' : '⚠️ Needs Work'} |
| 📝 Code Quality | ${scores.code}/100 | ${scores.code >= 80 ? '✅ Good' : '⚠️ Needs Work'} |

---

## AI Analysis

${aiAnalysis || '*AI analysis not available*'}

---

## Raw Data

### Meta Tags
\`\`\`json
${JSON.stringify(pageData.meta, null, 2)}
\`\`\`

### Page Structure
\`\`\`json
${JSON.stringify(pageData.structure, null, 2)}
\`\`\`

### Resources
\`\`\`json
${JSON.stringify(pageData.resources, null, 2)}
\`\`\`

---

*Generated by WebFix AI*
`;
}

async function captureAuditData(client, url) {
  const { Runtime, Performance } = client;
  
  const { result: metaResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      title: document.title,
      titleLength: document.title.length,
      description: document.querySelector('meta[name="description"]')?.content || null,
      descriptionLength: document.querySelector('meta[name="description"]')?.content?.length || 0,
      canonical: document.querySelector('link[rel="canonical"]')?.href || null,
      viewport: document.querySelector('meta[name="viewport"]')?.content || null,
      robots: document.querySelector('meta[name="robots"]')?.content || null,
      lang: document.documentElement.lang || null,
      ogTitle: document.querySelector('meta[property="og:title"]')?.content || null,
      ogDescription: document.querySelector('meta[property="og:description"]')?.content || null,
      ogImage: document.querySelector('meta[property="og:image"]')?.content || null
    })`,
    returnByValue: true
  });
  
  const { result: structureResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      h1Count: document.querySelectorAll('h1').length,
      h2Count: document.querySelectorAll('h2').length,
      h3Count: document.querySelectorAll('h3').length,
      imgCount: document.querySelectorAll('img').length,
      imgWithoutAlt: document.querySelectorAll('img:not([alt])').length,
      linkCount: document.querySelectorAll('a').length,
      formCount: document.querySelectorAll('form').length,
      buttonCount: document.querySelectorAll('button').length,
      inputsWithoutLabel: document.querySelectorAll('input:not([aria-label]):not([id])').length,
      hasNav: !!document.querySelector('nav'),
      hasMain: !!document.querySelector('main'),
      hasFooter: !!document.querySelector('footer'),
      hasHeader: !!document.querySelector('header')
    })`,
    returnByValue: true
  });
  
  const { result: resourceResult } = await Runtime.evaluate({
    expression: `JSON.stringify({
      scripts: document.querySelectorAll('script').length,
      inlineScripts: document.querySelectorAll('script:not([src])').length,
      stylesheets: document.querySelectorAll('link[rel="stylesheet"]').length,
      inlineStyles: document.querySelectorAll('style').length,
      iframes: document.querySelectorAll('iframe').length,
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

function buildAuditPrompt(url, pageData, depth) {
  return `You are an expert web auditor. Perform a comprehensive audit of this webpage.

**URL:** ${url}
**Audit Depth:** ${depth}

**PAGE DATA:**

Meta Tags:
${JSON.stringify(pageData.meta, null, 2)}

Page Structure:
${JSON.stringify(pageData.structure, null, 2)}

Resources:
${JSON.stringify(pageData.resources, null, 2)}

Performance:
- DOM Nodes: ${pageData.performance.Nodes || 'N/A'}
- JS Heap: ${Math.round((pageData.performance.JSHeapUsedSize || 0) / 1024 / 1024)}MB

**PROVIDE A DETAILED AUDIT:**

## Overall Assessment
Brief summary of the website's health and main concerns.

## Critical Issues (Must Fix)
List each critical issue with:
- Problem description
- Why it matters (impact on SEO/UX/Performance)
- Specific fix with code example

## SEO Analysis
- Current state
- Issues found
- Recommended fixes with code

## Accessibility Analysis  
- WCAG compliance issues
- Missing attributes
- Fixes needed

## Performance Analysis
- Resource loading issues
- Optimization opportunities

## Code Quality
- Best practices violations
- Improvements needed

## Priority Action List
Numbered list of fixes in order of importance.

Be specific and provide actual code fixes where applicable.`;
}
