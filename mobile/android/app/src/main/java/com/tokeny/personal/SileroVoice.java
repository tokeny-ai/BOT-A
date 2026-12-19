package com.tokeny.personal;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtException;
import ai.onnxruntime.OrtSession;
import java.nio.FloatBuffer;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/** One stateful 16 kHz Silero VAD per active microphone. One 32 ms frame
 * is processed with its preceding 64 samples; no disk or network I/O. */
final class SileroVoice implements AutoCloseable {
    private final OrtEnvironment env=OrtEnvironment.getEnvironment();
    private final OrtSession session;
    private final float[] pcm=new float[576];
    private float[][][] state=new float[2][1][128];
    private final boolean hasRate;

    SileroVoice(byte[] model) throws OrtException {
        try(OrtSession.SessionOptions options=new OrtSession.SessionOptions()){
            options.setInterOpNumThreads(1);
            options.setIntraOpNumThreads(1);
            session=env.createSession(model,options);
        }
        hasRate=session.getInputNames().contains("sr");
    }
    void reset(){
        Arrays.fill(pcm,0);
        state=new float[2][1][128];
    }
    float score(byte[] bytes,int length) throws OrtException {
        if(length!=1024)return 0;
        for(int i=0;i<512;i++)
            pcm[64+i]=(short)((bytes[i*2]&255)|(bytes[i*2+1]<<8))/32768f;
        try(OnnxTensor samples=OnnxTensor.createTensor(env,FloatBuffer.wrap(pcm),new long[]{1,576});
            OnnxTensor history=OnnxTensor.createTensor(env,state);
            OnnxTensor rate=hasRate?OnnxTensor.createTensor(env,Long.valueOf(16000L)):null){
            Map<String,OnnxTensor> inputs=new HashMap<>();
            inputs.put("input",samples);
            inputs.put("state",history);
            if(rate!=null)inputs.put("sr",rate);
            try(OrtSession.Result result=session.run(inputs)){
                state=(float[][][])result.get(1).getValue();
                System.arraycopy(pcm,512,pcm,0,64);
                return ((float[][])result.get(0).getValue())[0][0];
            }
        }
    }
    public void close() throws OrtException {session.close();}
}
