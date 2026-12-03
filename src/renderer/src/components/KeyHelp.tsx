import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/**
 * Where to get a service's API key (Settings → Artwork): the steps, and a code to scan that opens
 * the page on a phone, with its address under it for typing on a computer instead.
 */
export function KeyHelp({ url, steps }: { url: string; steps: string[] }) {
  const [qr, setQr] = useState<string | null>(null)
  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 200, errorCorrectionLevel: 'L', color: { dark: '#000000', light: '#ffffff' } })
      .then(setQr)
      .catch(() => setQr(null))
  }, [url])
  return (
    <div className="key-help">
      <ol className="key-help-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <figure className="key-help-link">
        {qr ? <img className="key-help-qr" src={qr} alt="" /> : <div className="key-help-qr" />}
        <figcaption>{url.replace(/^https:\/\//, '')}</figcaption>
      </figure>
    </div>
  )
}
