'use client'

import { DirectionProvider, MantineProvider, createTheme } from '@mantine/core'

const theme = createTheme({
  fontFamily: 'inherit',
  primaryColor: 'gray',
  defaultRadius: 'md',
  headings: { fontWeight: '600' }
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
