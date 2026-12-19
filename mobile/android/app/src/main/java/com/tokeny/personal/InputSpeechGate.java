package com.tokeny.personal;

/** On-device speech onset, 32 ms mono frames. Silence and trailing consonants
 * pass at their original cadence, even when the room noise floor changes. */
final class InputSpeechGate {
  private int voiced, confident, tail;
  private double floor;
  void reset() { voiced = confident = tail = 0; floor = 0; }

  boolean admit(float probability, byte[] pcm, int length) {
    if (length < 2) return false;
    double energy = 0;
    for (int i = 0; i + 1 < length; i += 2) {
      int sample = (pcm[i] & 255) | (pcm[i + 1] << 8);
      energy += (double) sample * sample;
    }
    return admit(probability, Math.sqrt(energy / (length / 2)));
  }

  boolean admit(float probability, double rms) {
    // Estimate background from non-speech only. Don't learn the speaker's
    // own voice or let a loud click disable the next quiet utterance.
    boolean model = Float.isFinite(probability);
    if (tail == 0 && (model ? probability < .2f : rms < 300))
      floor = .94 * floor + .06 * Math.min(480, rms);
    double minimum = Math.max(model ? 85 : 260, floor * (model ? 1.65 : 2.2));
    boolean audible = rms >= minimum;
    voiced = ((voiced << 1) | (audible && (!model || probability >= .62f) ? 1 : 0)) & 127;
    confident = ((confident << 1) | (audible && model && probability >= .86f ? 1 : 0)) & 63;
    // A short clear answer opens in 128 ms. Less confident speech must
    // persist for longer. Prefix buffering keeps the leading syllable.
    boolean onset = Integer.bitCount(confident) >= 4 || Integer.bitCount(voiced) >= (model ? 5 : 6);
    if (onset || (tail > 0 && audible && (!model || probability >= .38f))) tail = 8;
    if (tail == 0) return false;
    --tail;
    return true;
  }
}
