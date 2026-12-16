import { describe, it, expect } from 'vitest';
import { convertAssToTTMLDoc, parseAssContent, sanitizeSubtitleText, secondsToAssTime, timeToSeconds } from './assParser';

describe('Whisper subtitle parsing', () => {
  it('converts seconds to ASS time and back', () => {
    const time = secondsToAssTime(65.5);
    expect(time).toBe('0:01:05.50');
    expect(timeToSeconds(time)).toBe(65.5);
  });

  it('removes ASS formatting and escaped line breaks', () => {
    const dirty = '{\\an8}Texto com \\N quebra e {\\b1}negrito{\\b0} [música]';
    expect(sanitizeSubtitleText(dirty)).toBe('Texto com quebra e negrito [música]');
  });

  it('converts parsed ASS dialogue into timed subtitle segments', () => {
    const ass = `[Script Info]
Title: Teste
ScriptType: v4.00+

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,20,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,2,2,10,10,10,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:01.00,0:00:04.00,Default,,0,0,0,,Olá mundo!
`;
    const result = convertAssToTTMLDoc(parseAssContent(ass));
    expect(result.subtitles).toHaveLength(1);
    expect(result.subtitles[0]).toMatchObject({ begin: 1, end: 4, text: 'Olá mundo!' });
  });
});
