package dev.sernbeld.authority

import android.opengl.GLES30 as GL
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs

/** Source GLB geometry exported in the real Studio hand frame, rendered by
 * the existing diagnostic world shader. Ownership remains entirely in C++. */
internal class PlayerEquipmentPresentation(bytes:ByteArray){
    private val vao:Int
    private val vbo:Int
    private val count:Int
    private val transformed=FloatArray(16)
    private var last:FloatArray?=null
    private var lastActiveTick=-1L
    var draws=0;private set
    var activeFrames=0;private set
    var activeChanges=0;private set
    init{
        val b=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        val magic=ByteArray(8);b.get(magic);require(String(magic,Charsets.US_ASCII)=="SBEQGEO1")
        count=b.int;require(count in 3..900000&&count%3==0&&b.remaining()==count*24)
        val data=ByteBuffer.allocateDirect(count*24).order(ByteOrder.nativeOrder()).asFloatBuffer()
        repeat(count*6){val f=b.float;require(f.isFinite());data.put(f)};data.flip()
        val ids=IntArray(1);GL.glGenVertexArrays(1,ids,0);vao=ids[0];GL.glBindVertexArray(vao)
        GL.glGenBuffers(1,ids,0);vbo=ids[0];GL.glBindBuffer(GL.GL_ARRAY_BUFFER,vbo);GL.glBufferData(GL.GL_ARRAY_BUFFER,count*24,data,GL.GL_STATIC_DRAW)
        GL.glEnableVertexAttribArray(0);GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0)
        GL.glEnableVertexAttribArray(1);GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12)
        check(vao!=0&&vbo!=0)
    }
    fun resetEvidence(){last=null;lastActiveTick=-1L;draws=0;activeFrames=0;activeChanges=0}
    fun draw(mvp:FloatArray,hand:FloatArray,active:Boolean,tick:Long,loc:Int){
        check(hand.size==16&&hand.all{it.isFinite()})
        Matrix.multiplyMM(transformed,0,mvp,0,hand,0)
        GL.glUniformMatrix4fv(loc,1,false,transformed,0);GL.glBindVertexArray(vao);GL.glDrawArrays(GL.GL_TRIANGLES,0,count)
        if(draws==0)check(GL.glGetError()==GL.GL_NO_ERROR){"Equipment GLES draw failed"}
        draws++
        if(active&&tick!=lastActiveTick){
            activeFrames++
            if(last?.let{prior->hand.indices.any{abs(hand[it]-prior[it])>1e-6f}}==true)activeChanges++
            last=hand.copyOf();lastActiveTick=tick
        }else if(!active){last=null;lastActiveTick=-1L}
    }
}
