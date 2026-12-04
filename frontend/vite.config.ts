import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const passkeyKitDir = fileURLToPath(new URL('./node_modules/passkey-kit/dist/index.js', import.meta.url))
const passkeySdk = fileURLToPath(
  new URL('./node_modules/passkey-kit/node_modules/@stellar/stellar-sdk/lib/esm/index.js', import.meta.url),
)

const passkeySdkPeers: Plugin = {
  name: 'passkey-sdk-peers',
  enforce: 'pre',
  async resolveId(source, importer) {
    if (!importer || !/^@stellar\/stellar-sdk(\/|$)/.test(source)) return null
    if (!/node_modules[\\/](passkey-kit-sdk|sac-sdk)[\\/]/.test(importer)) return null
    return this.resolve(source, passkeyKitDir, { skipSelf: true })
  },
}

export default defineConfig({
  base: './',
  plugins: [passkeySdkPeers, react()],
  optimizeDeps: {
    rolldownOptions: { plugins: [passkeySdkPeers] },
  },
  resolve: {
    alias: [{ find: /^stellar-sdk-v16$/, replacement: passkeySdk }],
  },
})
