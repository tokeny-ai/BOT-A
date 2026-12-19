package com.tokeny.personal;

/** Local near-end speech detector for 16 kHz mono PCM. The output reference
 * is sampled at 4 kHz too, covering playback latency and acoustic delay. */
final class SpeechGate {
    private final double[] reference = new double[3200];
    private final double[] mic = new double[160];
    private int filled, write, voiced, confident, frames, probe;
    private double floor = 100;
    private long lastEcho;
    private int step;
    private int nextEcho = -1;

    synchronized void output(byte[] bytes, int offset, int length) {
        for (int i = offset; i+1 < offset+length; i+=2) {
            if (step++ % 6 != 0) continue;
            reference[write] = (short)((bytes[i]&255) | (bytes[i+1]<<8));
            write = (write+1)%reference.length;
            if (filled<reference.length) filled++;
        }
    }
    synchronized void reset(){
        write=filled=voiced=confident=frames=step=probe=0;
        floor=100;
        lastEcho=0;
        nextEcho=-1;
    }
    synchronized boolean probing() { return probe > 0; }
    private boolean clearCandidate() {
        voiced=confident=probe=0;
        return false;
    }
    // During playback require near-end speech both before and after ducking
    // the speaker. Never pause on a candidate, a single pop or uncertain VAD.
    synchronized boolean speech(byte[] bytes, int length, long elapsed, float probability) {
        double energy=0, peak=0;
        int n=0;
        for(int i=0; i+1<length && n<mic.length; i+=8){
            double v=(short)((bytes[i]&255)|(bytes[i+1]<<8));
            mic[n++]=v;
            energy+=v*v;
            peak=Math.max(peak, Math.abs(v));
        }
        if(n<80 || !Float.isFinite(probability))return clearCandidate();
        frames++;
        double rms=Math.sqrt(energy/n);
        if (probability < .25f && peak < 9*rms+1)
            floor=.94*floor+.06*Math.min(1600,rms);
        if(frames<=2 || elapsed-lastEcho<96 || peak>9*rms)
            return clearCandidate();
        if(rms<Math.max(210, floor*2.15) || probability<.70f){
            if ((voiced&1)==0) return clearCandidate();
            voiced=(voiced<<1)&1023;
            confident=(confident<<1)&1023;
            return false;
        }
        int base=(write+reference.length-filled)%reference.length;
        int predicted=nextEcho;
        nextEcho=-1;
        double best=.43;
        double total=0;
        for(int i=0;i<n && i<filled;i++){
            double x=reference[(base+i)%reference.length];total+=x*x;
        }
        for(int start=0;start<=filled-n;start++){
            if(total>n*6400){
                double dot=0;
                int j=base;
                for(int i=0;i<n;i++){
                    dot+=reference[j]*mic[i];
                    if(++j==reference.length)j=0;
                }
                // A vowel can resemble an unrelated part of a long playback
                // buffer. Weak matches must follow the playback timeline.
                double match=dot*dot/(total*energy);
                int delta=Math.abs(predicted-base);
                if(match>.50 || (match>.43 && predicted>=0 && Math.min(delta,reference.length-delta)<=2)){
                    lastEcho=elapsed;
                    return clearCandidate();
                }
                if(match>best){
                    best=match;
                    nextEcho=(base+n)%reference.length;
                }
            }
            double before=reference[base],after=reference[(base+n)%reference.length];
            total+=after*after-before*before;
            base=(base+1)%reference.length;
        }
        voiced=((voiced<<1)|1)&1023;
        confident=((confident<<1)|(probability>=.90f ? 1 : 0))&1023;
        if(probe==0) {
            if(Integer.bitCount(confident&31)>=4 && (voiced&3)==3) probe=1;
            return false;
        }
        // Seven voiced 32 ms frames including three after ducking. Require a fresh,
        // high-confidence ending so trailing VAD after noise cannot fire.
        if(++probe>9) return clearCandidate();
        return probe>=4 && Integer.bitCount(voiced)>=7 &&
            Integer.bitCount(confident)>=6 && (confident&3)==3;
    }
}
