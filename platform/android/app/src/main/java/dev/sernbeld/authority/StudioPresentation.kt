package dev.sernbeld.authority
import android.opengl.GLES30 as GL
import android.opengl.Matrix
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*

/** GPU presentation adapter. No authority, collision or save mutations. */
internal class StudioPresentation(bytes:ByteArray) {
    private val b=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    private fun uint():Int=b.int.also{require(it>=0)}
    private fun floats(n:Int)=FloatArray(n){b.float.also{require(it.isFinite())}}
    private fun buffer(values:FloatArray)=ByteBuffer.allocateDirect(values.size*4).order(ByteOrder.nativeOrder()).asFloatBuffer().apply{put(values);flip()}
    private fun shader(type:Int,source:String):Int{
        val id=GL.glCreateShader(type);GL.glShaderSource(id,source);GL.glCompileShader(id)
        val ok=IntArray(1);GL.glGetShaderiv(id,GL.GL_COMPILE_STATUS,ok,0);check(ok[0]!=0){GL.glGetShaderInfoLog(id)};return id
    }
    private val vertex="""#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 col;
layout(location=2) in float cover;
layout(location=3) in vec4 j0;
layout(location=4) in vec4 j1;
layout(location=5) in vec4 w0;
layout(location=6) in vec4 w1;
uniform vec4 realQ[47],dualQ[47];
uniform mat4 mvp,model;
uniform int mode;
uniform float linearMix;
out vec3 color,point;out float covered;
vec4 mul(vec4 a,vec4 b){return vec4(a.w*b.xyz+b.w*a.xyz+cross(a.xyz,b.xyz),a.w*b.w-dot(a.xyz,b.xyz));}
vec3 rot(vec4 q,vec3 p){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
vec3 move(vec4 q,vec4 d){return rot(q,pos)+2.*mul(d,vec4(-q.xyz,q.w)).xyz;}
void influence(float j,float w,vec4 anchor,inout vec4 q,inout vec4 d,inout float reliable,inout vec3 fallback,inout vec3 linear){
 if(w<=0.)return;vec4 a=realQ[int(j)],b=dualQ[int(j)];
 vec3 p=move(a,b);linear+=w*p;
 if(mode!=1)return;
 float alignment=dot(anchor,a),confidence=smoothstep(0.,.2,abs(alignment)),stable=w*confidence;
 float signedWeight=alignment<0.?-stable:stable;
 q+=a*signedWeight;d+=b*signedWeight;reliable+=stable;fallback+=(w-stable)*p;
}
void main(){
 vec4 anchor=realQ[int(j0.x)],q=vec4(0.),d=vec4(0.);float reliable=0.;vec3 fallback=vec3(0.),linear=vec3(0.);
 for(int i=0;i<4;i++){influence(j0[i],w0[i],anchor,q,d,reliable,fallback,linear);influence(j1[i],w1[i],anchor,q,d,reliable,fallback,linear);}
 vec3 p=linear;
 if(mode==1){float len=max(length(q),1.e-6);q/=len;d/=len;d-=q*dot(q,d);p=mix(reliable*move(q,d)+fallback,linear,linearMix);}
 vec4 world=model*vec4(p,1.);point=world.xyz;color=col;covered=cover;gl_Position=mvp*world;
}"""
    private val fragment="""#version 300 es
precision mediump float;
in vec3 color,point;in float covered;out vec4 frag;
void main(){if(covered>.999)discard;vec3 n=normalize(cross(dFdx(point),dFdy(point)));float l=.66+.34*abs(dot(n,normalize(vec3(.5,.8,.3))));frag=vec4(pow(clamp(color*l,0.,1.),vec3(.4545)),1.);}"""
    private data class Mesh(val mode:Int,val palette:Int,val count:Int,val blend:Float,val base:FloatArray,val vao:Int,val data:FloatArray,val r:FloatArray=FloatArray(47*4),val d:FloatArray=FloatArray(47*4))
    private val program:Int
    private val meshes:List<Mesh>
    private val clipCount:Int
    private val samples:Int
    private val durations:FloatArray
    private var phase=0.0
    private var heading=0.0
    private var active=0
    private var transition=1.0
    private var previousTick=-1.0
    private val world=FloatArray(16);private val model=FloatArray(16)
    val meshCount:Int get()=meshes.size
    var poseSignal=0f;private set
    init{
        val magic=ByteArray(8);b.get(magic);require(String(magic,Charsets.US_ASCII)=="SBAV1\u0000\u0000\u0000")
        val n=uint();clipCount=uint();samples=uint();require(uint()==47&&n in 4..12&&clipCount==6&&samples in 16..120)
        durations=floats(clipCount);require(durations.all{it>0})
        val vs=shader(GL.GL_VERTEX_SHADER,vertex);val fs=shader(GL.GL_FRAGMENT_SHADER,fragment)
        program=GL.glCreateProgram();GL.glAttachShader(program,vs);GL.glAttachShader(program,fs);GL.glLinkProgram(program)
        val ok=IntArray(1);GL.glGetProgramiv(program,GL.GL_LINK_STATUS,ok,0);check(ok[0]!=0){GL.glGetProgramInfoLog(program)}
        GL.glDeleteShader(vs);GL.glDeleteShader(fs)
        meshes=List(n){
            val mode=uint();val palette=uint();val vertices=uint();val count=uint();val blend=floats(1)[0];val base=floats(16)
            require(mode in 0..2&&palette in 1..47&&vertices in 3..150000&&count in 3..900000&&count%3==0&&blend in 0f..1f)
            val packed=floats(vertices*23);val ib=ByteBuffer.allocateDirect(count*4).order(ByteOrder.nativeOrder()).asIntBuffer()
            repeat(count){val j=uint();require(j<vertices);ib.put(j)};ib.flip()
            val data=floats(clipCount*samples*palette*8)
            GL.glGenVertexArrays(1,ok,0);val vao=ok[0];GL.glBindVertexArray(vao)
            GL.glGenBuffers(1,ok,0);GL.glBindBuffer(GL.GL_ARRAY_BUFFER,ok[0]);GL.glBufferData(GL.GL_ARRAY_BUFFER,packed.size*4,buffer(packed),GL.GL_STATIC_DRAW)
            GL.glGenBuffers(1,ok,0);GL.glBindBuffer(GL.GL_ELEMENT_ARRAY_BUFFER,ok[0]);GL.glBufferData(GL.GL_ELEMENT_ARRAY_BUFFER,count*4,ib,GL.GL_STATIC_DRAW)
            val sizes=intArrayOf(3,3,1,4,4,4,4);var offset=0
            for(i in sizes.indices){GL.glEnableVertexAttribArray(i);GL.glVertexAttribPointer(i,sizes[i],GL.GL_FLOAT,false,92,offset*4);offset+=sizes[i]}
            Mesh(mode,palette,count,blend,base,vao,data)
        }
        require(!b.hasRemaining());GL.glBindVertexArray(0)
    }
    fun draw(mvp:FloatArray,p:DoubleArray,dt:Double){
        val speed=hypot(p[5],p[7]);val next=when{p[10]>0->3;p[11]>0->5;p[8]==0.0->4;speed<.15->0;speed>4.5->2;else->1}
        if(previousTick<0||p[3]<previousTick){phase=0.0;transition=1.0}
        previousTick=p[3]
        if(next!=active){active=next;transition=0.0}
        transition=min(1.0,transition+dt*8)
        phase=(phase+dt/durations[active])%1.0
        if(speed>.12){val target=atan2(p[5],p[7]);heading+=atan2(sin(target-heading),cos(target-heading))*(1-exp(-12*dt))}
        Matrix.setIdentityM(world,0);Matrix.translateM(world,0,p[0].toFloat(),p[1].toFloat(),p[2].toFloat());Matrix.rotateM(world,0,(heading*180/PI).toFloat(),0f,1f,0f)
        GL.glUseProgram(program);GL.glUniformMatrix4fv(GL.glGetUniformLocation(program,"mvp"),1,false,mvp,0)
        val sample=phase*samples;val a=sample.toInt()%samples;val c=(a+1)%samples;val u=(sample-a).toFloat()
        for(m in meshes){
            for(j in 0 until m.palette){
                val ia=((active*samples+a)*m.palette+j)*8;val ic=((active*samples+c)*m.palette+j)*8
                var dot=0f;for(k in 0..3)dot+=m.data[ia+k]*m.data[ic+k]
                val sign=if(dot<0)-1f else 1f
                val k0=j*4;var norm=0f
                for(k in 0..3){val target=m.data[ia+k]*(1-u)+m.data[ic+k]*sign*u
                    val prev=m.r[k0+k];m.r[k0+k]=if(transition<1&&previousTick>0)prev+(target-prev)*transition.toFloat() else target
                    val td=m.data[ia+4+k]*(1-u)+m.data[ic+4+k]*sign*u
                    m.d[k0+k]=if(transition<1&&previousTick>0)m.d[k0+k]+(td-m.d[k0+k])*transition.toFloat() else td
                    norm+=m.r[k0+k]*m.r[k0+k]
                }
                val len=sqrt(norm).coerceAtLeast(1e-6f);var orth=0f
                for(k in 0..3){m.r[k0+k]/=len;m.d[k0+k]/=len;orth+=m.r[k0+k]*m.d[k0+k]}
                for(k in 0..3)m.d[k0+k]-=m.r[k0+k]*orth
            }
            if(m.mode==0)poseSignal=m.r[4]
            Matrix.multiplyMM(model,0,world,0,m.base,0)
            GL.glUniformMatrix4fv(GL.glGetUniformLocation(program,"model"),1,false,model,0)
            GL.glUniform1i(GL.glGetUniformLocation(program,"mode"),m.mode)
            GL.glUniform1f(GL.glGetUniformLocation(program,"linearMix"),m.blend)
            GL.glUniform4fv(GL.glGetUniformLocation(program,"realQ[0]"),m.palette,m.r,0)
            GL.glUniform4fv(GL.glGetUniformLocation(program,"dualQ[0]"),m.palette,m.d,0)
            GL.glBindVertexArray(m.vao);GL.glDrawElements(GL.GL_TRIANGLES,m.count,GL.GL_UNSIGNED_INT,0)
        }
    }
}
