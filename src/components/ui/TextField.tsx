import React, { forwardRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

interface Props extends TextInputProps {
  label?: string;
  hint?: string;
  error?: string | null;
  right?: React.ReactNode;
  mono?: boolean;
}

export const TextField = forwardRef<TextInput, Props>(function TextField(
  { label, hint, error, right, mono, style, onFocus, onBlur, ...rest },
  ref,
) {
  const { colors, scheme, type } = useTheme();
  const styles = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.wrap}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[styles.box, focused && styles.boxFocused, !!error && styles.boxError]}>
        <TextInput
          ref={ref}
          placeholderTextColor={colors.textMute}
          selectionColor={colors.link}
          cursorColor={colors.link}
          keyboardAppearance={scheme}
          accessibilityLabel={label}
          {...rest}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, mono && type.mono, rest.multiline && styles.multiline, style]}
        />
        {right}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
});

const useStyles = themed(({ colors, type }) =>
  StyleSheet.create({
    wrap: { gap: 6 },
    label: { ...type.overline, paddingHorizontal: 2 },
    box: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      borderWidth: 1.5,
      borderColor: colors.line,
      paddingRight: space.xs,
    },
    boxFocused: { borderColor: colors.link },
    boxError: { borderColor: colors.danger },
    input: {
      flex: 1,
      color: colors.text,
      fontFamily: font.regular,
      fontSize: 17,
      paddingHorizontal: space.md,
      paddingVertical: 12,
      minHeight: 48,
    },
    multiline: { minHeight: 96, textAlignVertical: 'top' },
    hint: { ...type.caption, paddingHorizontal: 2 },
    error: { ...type.caption, color: colors.danger, paddingHorizontal: 2 },
  }),
);
