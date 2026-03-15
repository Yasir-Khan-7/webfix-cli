import chalk from 'chalk';
import ora from 'ora';
import fs from 'fs';
import path from 'path';
import { BrowserConnection } from '../utils/browser-connection.js';
import { launchBrowser } from '../utils/browser-launcher.js';

export async function screenshotCommand(url, options) {
  console.log(chalk.cyan(`\n📸 Screenshot: ${url}\n`));
  
  const spinner = ora('Launching browser...').start();
  
  let browser, browserConnection;
  
  try {
    browser = await launchBrowser();
    browserConnection = new BrowserConnection();
    await browserConnection.connect(browser.port);
    
    spinner.text = 'Loading page...';
    
    const { Page, Runtime } = browserConnection.client;
    await Page.enable();
    
    await Page.navigate({ url });
    await Page.loadEventFired();
    
    // Wait for dynamic content
    const waitTime = options.wait ? parseInt(options.wait) * 1000 : 2000;
    await new Promise(resolve => setTimeout(resolve, waitTime));
    
    spinner.text = 'Capturing screenshot...';
    
    // Get page info for filename
    const { result: pageInfo } = await Runtime.evaluate({
      expression: `JSON.stringify({
        title: document.title,
        h1: document.querySelector('h1')?.textContent?.trim() || '',
        pathname: window.location.pathname
      })`,
      returnByValue: true
    });
    
    const info = JSON.parse(pageInfo.value || '{}');
    
    // Generate filename
    const filename = generateFilename(url, info, options.name);
    
    // Capture screenshot
    const screenshotParams = {
      format: options.format || 'png',
      quality: options.format === 'jpeg' ? (options.quality || 80) : undefined
    };
    
    if (options.fullPage) {
      // Get full page dimensions
      const { result: dimensions } = await Runtime.evaluate({
        expression: `JSON.stringify({
          width: Math.max(document.body.scrollWidth, document.documentElement.scrollWidth),
          height: Math.max(document.body.scrollHeight, document.documentElement.scrollHeight)
        })`,
        returnByValue: true
      });
      const dims = JSON.parse(dimensions.value);
      
      // Set viewport to full page
      await Page.setDeviceMetricsOverride({
        width: dims.width,
        height: dims.height,
        deviceScaleFactor: 1,
        mobile: false
      });
      
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    
    const { data } = await Page.captureScreenshot(screenshotParams);
    
    // Save screenshot
    const outputDir = options.output || './screenshots';
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
    
    const filepath = path.join(outputDir, filename);
    fs.writeFileSync(filepath, Buffer.from(data, 'base64'));
    
    browserConnection.disconnect();
    
    spinner.succeed('Screenshot captured');
    
    console.log(chalk.green(`\n✅ Saved: ${chalk.cyan(filepath)}`));
    console.log(chalk.blueBright(`   Size: ${getFileSize(filepath)}`));
    console.log(chalk.blueBright(`   Page: ${info.title || url}\n`));
    
    // Show additional info
    if (options.fullPage) {
      console.log(chalk.blueBright('   Type: Full page screenshot'));
    }
    
  } catch (error) {
    spinner.fail(`Screenshot error: ${error.message}`);
  }
}

function generateFilename(url, pageInfo, customName) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  
  if (customName) {
    return `${sanitizeFilename(customName)}.png`;
  }
  
  // Try to create a meaningful name from page info
  let pageName = '';
  
  // Use pathname to identify page section
  const urlObj = new URL(url);
  const pathname = urlObj.pathname;
  
  if (pathname && pathname !== '/') {
    // Convert /about-us/ to "about-us"
    pageName = pathname
      .replace(/^\/|\/$/g, '')  // Remove leading/trailing slashes
      .replace(/\//g, '-')       // Replace slashes with dashes
      .replace(/[^a-zA-Z0-9-]/g, ''); // Remove special chars
  } else if (pageInfo.h1) {
    // Use H1 if no pathname
    pageName = sanitizeFilename(pageInfo.h1.slice(0, 30));
  } else if (pageInfo.title) {
    // Use title as fallback
    pageName = sanitizeFilename(pageInfo.title.slice(0, 30));
  } else {
    pageName = 'homepage';
  }
  
  // Get domain for context
  const domain = urlObj.hostname.replace('www.', '').split('.')[0];
  
  return `${domain}-${pageName || 'page'}-${timestamp}.png`;
}

function sanitizeFilename(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50);
}

function getFileSize(filepath) {
  const stats = fs.statSync(filepath);
  const bytes = stats.size;
  if (bytes >= 1e6) return `${(bytes / 1e6).toFixed(2)} MB`;
  if (bytes >= 1e3) return `${(bytes / 1e3).toFixed(2)} KB`;
  return `${bytes} bytes`;
}
