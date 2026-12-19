package com.tokeny.personal;

/** Runs on the host JVM with deterministic PCM and simulated Silero scores. */
public class SpeechGateTest {
  private static final SpeechGate gate = new SpeechGate();
  private static long now;
  private static boolean frame(byte[] b, float p) {
    now += 32;
    return gate.speech(b, b.length, now, p);
  }
  private static byte[] pcm(int amplitude) {
    byte[] b = new byte[1024];
    for (int i=0; i<512; i++) {
      int x = (int)(amplitude * Math.sin(.091*i));
      b[2*i] = (byte)x;
      b[2*i+1] = (byte)(x>>8);
    }
    return b;
  }
  private static void check(boolean ok) {
    if (!ok) throw new AssertionError("barge-in at " + now);
  }
  public static void main(String[] args) {
    byte[] room=pcm(70), voice=pcm(1300), pop=new byte[1024];
    pop[1]=120;
    for (int i=0;i<90;i++) check(!frame(pop,.99f));
    for (int i=0;i<40;i++) check(!frame(voice,Float.NaN));
    for (int i=0;i<10;i++) {
      for (int j=0;j<3;j++) check(!frame(voice,.98f));
      check(!gate.probing());
      for (int j=0;j<4;j++) check(!frame(room,.1f));
    }
    for(int i=0;i<5;i++) check(!frame(voice,.99f));
    check(gate.probing());
    for(int i=0;i<3;i++) check(!frame(room,.2f));
    check(!gate.probing());
    for(int i=0;i<60;i++) check(!frame(pcm(920),.05f));
    for(int i=0;i<20;i++) check(!frame(pcm(1040),.96f));
    gate.reset();
    check(!gate.probing());
    for(int i=0;i<8;i++) check(!frame(room,.05f));
    for(int i=0;i<6;i++) check(!frame(voice,.99f));
    check(frame(voice,.99f));
    System.out.println("playback interruption gate OK");
  }
}
