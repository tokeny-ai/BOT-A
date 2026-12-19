package com.tokeny.personal;
public class InputSpeechGateTest {
  static void check(boolean ok, String name) {
    if (!ok) throw new AssertionError(name);
  }
  public static void main(String[] args) {
    InputSpeechGate g = new InputSpeechGate();
    for (int i=0;i<500;i++) check(!g.admit(i%11<3 ? .98f : .12f, 800), "transient");
    g.reset();
    for (int i=0;i<40;i++) check(!g.admit(.98f, 24), "distant/quiet");
    for (int i=0;i<80;i++) check(!g.admit(.08f, 200), "ambient");
    for (int i=0;i<10;i++) check(!g.admit(.96f, 215), "noise floor");
    for (int i=0;i<3;i++) check(!g.admit(.94f, 600), "attack");
    check(g.admit(.94f, 600), "short reply");
    for (int i=0;i<6;i++) check(g.admit(.04f, 0), "gap");
    for (int i=0;i<14;i++) g.admit(0,0);
    check(!g.admit(.45f, 700), "tail");
    g.reset();
    byte[] pcm = new byte[1024];
    for(int i=1;i<pcm.length;i+=2) pcm[i]=(byte)(i%4==1?1:-1);
    for (int i=0;i<4;i++) check(!g.admit(.7f,pcm,1024), "soft attack");
    check(g.admit(.7f,pcm,1024), "soft speech");
    g.reset();
    for (int i=0;i<5;i++) check(!g.admit(Float.NaN, 420), "fallback click");
    check(g.admit(Float.NaN, 420), "fallback speech");
    g.reset();
    check(!g.admit(.99f, 1200), "new turn");
    System.out.println("input gate OK");
  }
}
