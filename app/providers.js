'use client'

import { DirectionProvider, MantineProvider, createTheme } from '@mantine/core'

const theme = createTheme({
  fontFamily: 'inherit',
  primaryColor: 'gray',
  defaultRadius: 'md',
  headings: { fontWeight: '600' },
  colors: {
    dark: [
      '#f4f4f5',
      '#d4d4d8',
      '#a1a1aa',
      '#8b8b93',
      '#3f3f46',
      '#2a2a2e',
      '#1c1c1f',
      '#141416',
      '#101012',
      '#0b0b0c'
    ]
  }
})

export default function Providers({ children }) {
  return (
    <DirectionProvider initialDirection="rtl">
      <MantineProvider theme={theme} defaultColorScheme="dark" forceColorScheme="dark">
        {children}
      </MantineProvider>
    </DirectionProvider>
  )
}
