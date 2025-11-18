/**
 * Color Scheme for the Application
 * 
 * Main Color: #542cfc (Purple)
 * Supporting Colors:
 * - Light Purple: #dfd6fc
 * - Medium Purple: #9378fc
 * - Medium Light Purple: #ac94fc
 */

export const colors = {
  // Primary Colors
  primary: {
    main: '#542cfc',
    light: '#ac94fc',
    medium: '#9378fc',
    veryLight: '#dfd6fc',
    dark: '#3d1fb8',
    darker: '#2a1580',
  },
  
  // Semantic Colors
  success: {
    main: '#10b981',
    light: '#6ee7b7',
    dark: '#059669',
  },
  
  error: {
    main: '#ef4444',
    light: '#fca5a5',
    dark: '#dc2626',
  },
  
  warning: {
    main: '#f59e0b',
    light: '#fcd34d',
    dark: '#d97706',
  },
  
  info: {
    main: '#3b82f6',
    light: '#93c5fd',
    dark: '#2563eb',
  },
  
  // Neutral Colors
  gray: {
    50: '#f9fafb',
    100: '#f3f4f6',
    200: '#e5e7eb',
    300: '#d1d5db',
    400: '#9ca3af',
    500: '#6b7280',
    600: '#4b5563',
    700: '#374151',
    800: '#1f2937',
    900: '#111827',
  },
  
  // Background Colors
  background: {
    primary: '#ffffff',
    secondary: '#f9fafb',
    tertiary: '#f3f4f6',
    gradient: 'linear-gradient(135deg, #dfd6fc 0%, #ac94fc 50%, #9378fc 100%)',
    gradientLight: 'linear-gradient(135deg, #f9f7ff 0%, #f0ebff 100%)',
  },
  
  // Text Colors
  text: {
    primary: '#111827',
    secondary: '#4b5563',
    tertiary: '#6b7280',
    inverse: '#ffffff',
    onPrimary: '#ffffff',
  },
}

export default colors

