import CDP from 'chrome-remote-interface';

export class BrowserConnection {
  constructor(port = 9222) {
    this.port = port;
    this.client = null;
    this.target = null;
  }

  async connect() {
    try {
      // Get list of available targets
      const targets = await CDP.List({ port: this.port });
      
      if (targets.length === 0) {
        throw new Error('No browser targets available');
      }

      // Connect to first page target
      const pageTarget = targets.find(t => t.type === 'page') || targets[0];
      
      this.client = await CDP({ 
        port: this.port,
        target: pageTarget 
      });

      this.target = pageTarget;
      return this.client;
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        throw new Error(`Cannot connect to browser on port ${this.port}. Is the browser running with --remote-debugging-port=${this.port}?`);
      }
      throw error;
    }
  }

  async getPages() {
    try {
      const targets = await CDP.List({ port: this.port });
      return targets
        .filter(t => t.type === 'page')
        .map(t => ({
          id: t.id,
          title: t.title,
          url: t.url,
          type: t.type
        }));
    } catch (error) {
      throw new Error(`Failed to list pages: ${error.message}`);
    }
  }

  async attachToPage(pageId) {
    try {
      const targets = await CDP.List({ port: this.port });
      const target = targets.find(t => t.id === pageId);
      
      if (!target) {
        throw new Error(`Page with ID ${pageId} not found`);
      }

      // Disconnect existing client if any
      if (this.client) {
        await this.client.close();
      }

      // Connect to specific page
      this.client = await CDP({ 
        port: this.port,
        target 
      });

      this.target = target;
      return this.client;
    } catch (error) {
      throw new Error(`Failed to attach to page: ${error.message}`);
    }
  }

  async disconnect() {
    if (this.client) {
      try {
        await this.client.close();
      } catch (error) {
        // Ignore close errors
      }
      this.client = null;
    }
  }

  async evaluate(expression, awaitPromise = false) {
    if (!this.client) {
      throw new Error('Not connected to browser');
    }

    await this.client.Runtime.enable();
    
    const { result, exceptionDetails } = await this.client.Runtime.evaluate({
      expression,
      returnByValue: true,
      awaitPromise
    });

    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    }

    return result.value;
  }

  async getDocument() {
    if (!this.client) {
      throw new Error('Not connected to browser');
    }

    await this.client.DOM.enable();
    const { root } = await this.client.DOM.getDocument();
    return root;
  }

  async querySelector(selector) {
    const root = await this.getDocument();
    const { nodeId } = await this.client.DOM.querySelector({
      nodeId: root.nodeId,
      selector
    });
    return nodeId;
  }

  async querySelectorAll(selector) {
    const root = await this.getDocument();
    const { nodeIds } = await this.client.DOM.querySelectorAll({
      nodeId: root.nodeId,
      selector
    });
    return nodeIds;
  }
}
