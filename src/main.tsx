import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { StoreProvider } from '@/app/StoreProvider'
import { createSimulatedFeed } from '@/feed/simulatedFeed'
import { createParkingStore } from '@/store/parkingStore'
import './index.css'

// The only line that knows where readings come from. Pass a different
// SensorFeed here to connect real hardware.
const store = createParkingStore(createSimulatedFeed())
store.resume()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <StoreProvider store={store}>
      <App />
    </StoreProvider>
  </StrictMode>,
)
