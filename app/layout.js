import { ColorSchemeScript } from '@mantine/core'
import { Vazirmatn } from 'next/font/google'
import Providers from './providers'
import '@mantine/core/styles.css'
import './globals.css'

const vazir = Vazirmatn({
  subsets: ['arabic'],
  weight: ['400', '500', '600', '700']
})

export const metadata = {
  title: 'پیام‌گروه',
  description: 'ارسال گروهی پیامک'
}

export default function RootLayout({ children }) {
  return (
    <html lang="fa" dir="rtl" data-mantine-color-scheme="dark">
      <head>
        <ColorSchemeScript forceColorScheme="dark" />
      </head>
      <body className={vazir.className}>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
