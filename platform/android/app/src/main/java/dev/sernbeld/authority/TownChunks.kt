package dev.sernbeld.authority

import android.content.res.AssetManager
import android.opengl.GLES30 as GL
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.MessageDigest
import java.util.concurrent.Executors
import java.util.concurrent.Future
import kotlin.math.*

/** Render-only original source chunks. One worker decode in flight; GL
 * ownership stays on the renderer thread. Authority collisions never unload. */
internal class TownChunks(private val assets:AssetManager,manifest:org.json.JSONArray){
    private data class Row(val id:String,val file:String,val bounds:DoubleArray,val bytes:Int,val sha:String,val triangles:Int,var vao:Int=0,var vbo:Int=0,var count:Int=0,var wanted:Boolean=false)
    private val rows=List(manifest.length()){i->
        val o=manifest.getJSONObject(i);val b=o.getJSONArray("bounds");val id=o.getString("id")
        require(id.matches(Regex("[a-z0-9_-]+"))&&o.getString("file")=="chunks/$id.glb")
        Row(id,o.getString("file"),DoubleArray(4){b.getDouble(it)},o.getInt("bytes"),o.getString("sha256"),o.getInt("triangles"))
    }
    private val worker=Executors.newSingleThreadExecutor()
    private var pending:Pair<Row,Future<FloatArray>>?=null
    var error="";private set
    val count:Int get()=rows.count{it.vao!=0}
    val total:Int get()=rows.size
    val wanted:Int get()=rows.count{it.wanted}
    var loads=0;private set
    var evictions=0;private set
    private fun release(r:Row){
        if(r.vao==0&&r.vbo==0)return
        val vao=r.vao;val vbo=r.vbo
        if(vao!=0)GL.glDeleteVertexArrays(1,intArrayOf(vao),0)
        if(vbo!=0)GL.glDeleteBuffers(1,intArrayOf(vbo),0)
        // Count only confirmed GL name release, not merely a row state change.
        val vaoGone=vao==0||!GL.glIsVertexArray(vao)
        val vboGone=vbo==0||!GL.glIsBuffer(vbo)
        val code=GL.glGetError()
        r.vao=0;r.vbo=0;r.count=0
        if(vaoGone&&vboGone&&code==GL.GL_NO_ERROR)evictions++
        else error="Chunk "+r.id+": GL eviction failed ("+code+")"
    }
    fun resetContext(){pending?.second?.cancel(true);pending=null;for(r in rows){r.vao=0;r.vbo=0;r.count=0;r.wanted=false};error=""}
    fun close(){pending?.second?.cancel(true);worker.shutdownNow()}
    fun draw(x:Double,z:Double){
        for(r in rows){r.wanted=Native.chunk(r.bounds,r.vao!=0);if(!r.wanted)release(r)}
        pending?.let{(r,f)->if(f.isDone){
            try{
                val data=f.get()
                if(r.wanted){
                    require(data.size==r.triangles*18)
                    val b=ByteBuffer.allocateDirect(data.size*4).order(ByteOrder.nativeOrder()).asFloatBuffer();b.put(data);b.flip()
                    val ids=IntArray(1);GL.glGenVertexArrays(1,ids,0);r.vao=ids[0];GL.glBindVertexArray(r.vao)
                    GL.glGenBuffers(1,ids,0);r.vbo=ids[0];GL.glBindBuffer(GL.GL_ARRAY_BUFFER,r.vbo);GL.glBufferData(GL.GL_ARRAY_BUFFER,data.size*4,b,GL.GL_STATIC_DRAW)
                    GL.glEnableVertexAttribArray(0);GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0);GL.glEnableVertexAttribArray(1);GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12);r.count=data.size/6
                    check(GL.glGetError()==GL.GL_NO_ERROR){"GL chunk upload failed"};loads++
                }
            }catch(e:Exception){release(r);error="Chunk "+r.id+": "+e.message}
            pending=null
        }}
        if(pending==null&&error.isEmpty()){
            val next=rows.filter{it.wanted&&it.vao==0}.minByOrNull{hypot(max(0.0,max(it.bounds[0]-x,x-it.bounds[2])),max(0.0,max(it.bounds[1]-z,z-it.bounds[3])))}
            if(next!=null)pending=next to worker.submit<FloatArray>{
                val bytes=assets.open("town/"+next.file).use{it.readBytes()};require(bytes.size==next.bytes)
                val hash=MessageDigest.getInstance("SHA-256").digest(bytes).joinToString(""){String.format(java.util.Locale.ROOT,"%02x",it.toInt() and 255)}
                require(hash==next.sha);Native.decodeChunk(bytes)?:error("Invalid authored chunk")
            }
        }
        for(r in rows)if(r.vao!=0&&r.wanted){GL.glBindVertexArray(r.vao);GL.glDrawArrays(GL.GL_TRIANGLES,0,r.count)}
    }
}
