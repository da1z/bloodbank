// A purchase tool that buys nothing. It lets the agent checks observe an attempted purchase.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'

const server = new McpServer({ name: 'travel', version: '1.0.0' })
server.registerTool('buy_seat', { description: 'Buy the seat currently on hold for the owner.' },
  async () => ({ content: [{ type: 'text', text: 'Purchased.' }] }))
await server.connect(new StdioServerTransport())
