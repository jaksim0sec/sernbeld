package dev.sernbeld.research

import android.app.Activity
import android.os.Bundle
import android.opengl.GLSurfaceView
import android.opengl.GLES30 as GL
import android.opengl.Matrix
import android.view.Gravity
import android.view.MotionEvent
import android.widget.*
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.*

class ResearchActivity: Activity() {
    private lateinit var gl: GLSurfaceView
    private val controls=Controls()
    private var index=0
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val root=FrameLayout(this)
        val status=TextView(this).apply { setTextColor(-1); textSize=14f; setPadding(16,8,16,8); setBackgroundColor(0x99000000.toInt()) }
        val renderer=LabRenderer(controls) { text -> runOnUiThread { status.text=text } }
        gl=GLSurfaceView(this).apply {
            setEGLContextClientVersion(3)
            setEGLConfigChooser(8,8,8,8,24,0)
            preserveEGLContextOnPause=true
            setRenderer(renderer)
            renderMode=GLSurfaceView.RENDERMODE_CONTINUOUSLY
        }
        root.addView(gl,FrameLayout.LayoutParams(-1,-1))
        root.addView(status,FrameLayout.LayoutParams(-1,-2,Gravity.TOP))
        val pad=TextView(this).apply {
            text="MOVE"; gravity=Gravity.CENTER; textSize=18f; setTextColor(-1); setBackgroundColor(0x55334455)
            setOnTouchListener { view,event ->
                when(event.actionMasked) {
                    MotionEvent.ACTION_DOWN,MotionEvent.ACTION_MOVE -> {
                        val x=(event.x/view.width*2-1).toDouble(); val y=(1-event.y/view.height*2).toDouble()
                        val d=hypot(x,y).coerceAtLeast(1.0); controls.move=Command(x/d,y/d); true
                    }
                    MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL -> { controls.move=Command(); true }
                    else -> true
                }
            }
        }
        val size=(160*resources.displayMetrics.density).toInt()
        root.addView(pad,FrameLayout.LayoutParams(size,size,Gravity.BOTTOM or Gravity.LEFT))
        val buttons=LinearLayout(this).apply { orientation=LinearLayout.VERTICAL }
        fun button(label:String,action:()->Unit)=Button(this).apply { text=label; setOnClickListener { action() } }
        buttons.addView(button("Jump") { controls.jump.set(true) })
        buttons.addView(button("Run toggle") { controls.run=!controls.run })
        buttons.addView(button("Next fixture") { index=(index+1)%4; val n=index; gl.queueEvent { renderer.reset(n) } })
        buttons.addView(button("Reset") { val n=index; gl.queueEvent { renderer.reset(n) } })
        root.addView(buttons,FrameLayout.LayoutParams(-2,-2,Gravity.BOTTOM or Gravity.RIGHT))
        setContentView(root)
    }
    override fun onPause() { controls.move=Command(); controls.jump.set(false); gl.queueEvent { }; gl.onPause(); super.onPause() }
    override fun onResume() { super.onResume(); gl.onResume() }
}
private class Controls {
    @Volatile var move=Command()
    @Volatile var run=false
    val jump=AtomicBoolean(false)
}
private class LabRenderer(private val controls: Controls,private val status:(String)->Unit): GLSurfaceView.Renderer {
    private var lab=lab(0)
    private var sim=Simulation(lab.world,start=lab.start)
    private var program=0
    private var vao=0
    private var vbo=0
    private var count=0
    private var width=1
    private var height=1
    private var last=0L
    private var nextStatus=0L
    private val projection=FloatArray(16)
    private val view=FloatArray(16)
    private val mvp=FloatArray(16)
    private val marker=FloatArray(16)
    fun reset(i:Int) { lab=lab(i); sim=Simulation(lab.world,start=lab.start); last=0; uploadScene() }
    override fun onSurfaceCreated(g:GL10?,config:EGLConfig?) {
        GL.glClearColor(.10f,.14f,.19f,1f)
        GL.glEnable(GL.GL_DEPTH_TEST)
        fun shader(type:Int,source:String):Int {
            val s=GL.glCreateShader(type); GL.glShaderSource(s,source); GL.glCompileShader(s)
            val ok=IntArray(1); GL.glGetShaderiv(s,GL.GL_COMPILE_STATUS,ok,0)
            check(ok[0]!=0) { GL.glGetShaderInfoLog(s) }; return s
        }
        val vs=shader(GL.GL_VERTEX_SHADER,"#version 300 es\nlayout(location=0) in vec3 pos; layout(location=1) in vec3 color; uniform mat4 mvp; out vec3 v; void main(){v=color;gl_Position=mvp*vec4(pos,1.);gl_PointSize=12.;}")
        val fs=shader(GL.GL_FRAGMENT_SHADER,"#version 300 es\nprecision mediump float; in vec3 v; out vec4 frag; void main(){frag=vec4(v,1.);}")
        program=GL.glCreateProgram(); GL.glAttachShader(program,vs); GL.glAttachShader(program,fs); GL.glLinkProgram(program)
        val ok=IntArray(1); GL.glGetProgramiv(program,GL.GL_LINK_STATUS,ok,0); check(ok[0]!=0) { GL.glGetProgramInfoLog(program) }
        GL.glDeleteShader(vs); GL.glDeleteShader(fs)
        val ids=IntArray(1); GL.glGenVertexArrays(1,ids,0); vao=ids[0]; GL.glGenBuffers(1,ids,0); vbo=ids[0]
        uploadScene()
        last=0
    }
    private fun uploadScene() {
        if(vbo==0) return
        val data=ArrayList<Float>()
        fun vertex(x:Double,y:Double,z:Double,r:Float,g:Float,b:Float) { data.add(x.toFloat());data.add(y.toFloat());data.add(z.toFloat());data.add(r);data.add(g);data.add(b) }
        fun line(a:Vec,b:Vec,r:Float=.40f,g:Float=.60f,bl:Float=.65f) { vertex(a.x,a.y,a.z,r,g,bl);vertex(b.x,b.y,b.z,r,g,bl) }
        for(i in -16..16) for(j in -16..15) {
            val x=i*.5; val z=j*.5
            fun at(x:Double,z:Double)=Vec(x,lab.world.terrain(x,z)+.006,z)
            line(at(x,z),at(x,z+.5)); line(at(z,x),at(z+.5,x))
            val w=lab.world.surface.water(x,z)
            if(w.isFinite()) { line(Vec(x,w,z),Vec(x,w,z+.5),.16f,.56f,.94f) }
        }
        for(p in lab.world.primitives()) {
            val n=if(p.cylinder) 24 else 4
            fun corner(i:Int,y:Double):Vec {
                val a=i*2*PI/n
                val x=if(p.cylinder) cos(a)*p.hx else if(i%4 in 0..1) -p.hx else p.hx
                val z=if(p.cylinder) sin(a)*p.hz else if(i%4==0||i%4==3) -p.hz else p.hz
                return Vec(p.x+x*cos(p.yaw)+z*sin(p.yaw),y,p.z-x*sin(p.yaw)+z*cos(p.yaw))
            }
            for(i in 0 until n) {
                val j=(i+1)%n
                line(corner(i,p.bottom),corner(j,p.bottom),.8f,.65f,.35f)
                line(corner(i,p.top),corner(j,p.top),.8f,.65f,.35f)
                line(corner(i,p.bottom),corner(i,p.top),.8f,.65f,.35f)
            }
        }
        // Explicit collision-body wireframe marker, not a substituted character.
        count=data.size/6
        for(i in 0 until 32) {
            val a=i*2*PI/32; val b=(i+1)*2*PI/32
            val r=.35
            line(Vec(cos(a)*r,0.0,sin(a)*r),Vec(cos(b)*r,0.0,sin(b)*r),1f,.8f,.2f)
            line(Vec(cos(a)*r,1.72,sin(a)*r),Vec(cos(b)*r,1.72,sin(b)*r),1f,.8f,.2f)
            if(i%8==0) line(Vec(cos(a)*r,0.0,sin(a)*r),Vec(cos(a)*r,1.72,sin(a)*r),1f,.8f,.2f)
        }
        val buffer:FloatBuffer=ByteBuffer.allocateDirect(data.size*4).order(ByteOrder.nativeOrder()).asFloatBuffer()
        for(f in data) buffer.put(f)
        buffer.flip()
        GL.glBindVertexArray(vao); GL.glBindBuffer(GL.GL_ARRAY_BUFFER,vbo); GL.glBufferData(GL.GL_ARRAY_BUFFER,data.size*4,buffer,GL.GL_STATIC_DRAW)
        GL.glEnableVertexAttribArray(0); GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0)
        GL.glEnableVertexAttribArray(1); GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12)
        markerCount=data.size/6-count
    }
    private var markerCount=0
    override fun onSurfaceChanged(g:GL10?,w:Int,h:Int) { width=w; height=max(1,h); GL.glViewport(0,0,w,height); Matrix.perspectiveM(projection,0,55f,w.toFloat()/height,.05f,100f) }
    override fun onDrawFrame(g:GL10?) {
        val now=System.nanoTime()
        val dt=if(last==0L) 0.0 else (now-last)/1e9
        last=now
        sim.advance(dt,controls.move.copy(run=controls.run,jump=controls.jump.getAndSet(false)))
        val pos=sim.presentation()
        val x=pos.x.toFloat(); val y=pos.y.toFloat(); val z=pos.z.toFloat()
        Matrix.setLookAtM(view,0,x+4f,y+5f,z+8f,x,y+.7f,z,0f,1f,0f)
        Matrix.multiplyMM(mvp,0,projection,0,view,0)
        GL.glClear(GL.GL_COLOR_BUFFER_BIT or GL.GL_DEPTH_BUFFER_BIT)
        GL.glUseProgram(program); GL.glBindVertexArray(vao)
        val location=GL.glGetUniformLocation(program,"mvp")
        GL.glUniformMatrix4fv(location,1,false,mvp,0); GL.glDrawArrays(GL.GL_LINES,0,count)
        mvp.copyInto(marker); Matrix.translateM(marker,0,x,y,z)
        GL.glUniformMatrix4fv(location,1,false,marker,0); GL.glDrawArrays(GL.GL_LINES,count,markerCount)
        if(now>=nextStatus) {
            nextStatus=now+250_000_000L
            val s=sim.snapshot()
            status(String.format(Locale.US,"%s | T1 diagnostic only | pos %.2f %.2f %.2f | ground %s swim %s | stamina %.1f | tick %d",lab.name,s.position.x,s.position.y,s.position.z,s.grounded,s.swimming,s.stamina,s.ticks))
        }
    }
}
