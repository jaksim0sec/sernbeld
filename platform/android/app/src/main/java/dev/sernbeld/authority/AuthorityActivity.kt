package dev.sernbeld.authority

import android.app.Activity
import android.os.Bundle
import android.opengl.GLSurfaceView
import android.opengl.GLES30 as GL
import android.opengl.Matrix
import android.view.Gravity
import android.view.MotionEvent
import android.widget.*
import android.content.res.AssetManager
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.security.SecureRandom
import java.util.concurrent.atomic.AtomicBoolean
import android.util.AtomicFile
import java.io.File
import javax.microedition.khronos.egl.EGLConfig
import javax.microedition.khronos.opengles.GL10
import kotlin.math.*

object Native {
    init { System.loadLibrary("sernbeld_authority_preview") }
    external fun init(scene: ByteArray, glb: ByteArray, low: Int, high: Int, details:IntArray): Boolean
    external fun detailVertices(): FloatArray
    external fun decodeChunk(bytes:ByteArray): FloatArray?
    external fun chunk(bounds:DoubleArray,active:Boolean): Boolean
    external fun interior(room:DoubleArray,active:Boolean): Int
    external fun step(x: Int,z: Int,run: Boolean,jump: Boolean): DoubleArray?
    external fun state(): DoubleArray?
    external fun targets(): DoubleArray?
    external fun nearby(): Int
    external fun interact(id:Int): String?
    external fun gatherState(): String?
    external fun economy(): String?
    external fun playerEquipment(): String?
    external fun economyCommand(revision:Int,op:Int,target:Int,lot:Int,quantity:Int,price:Int):Boolean
    external fun dodge(x:Int,z:Int):Boolean
    external fun dodgeState():DoubleArray?
    external fun reactionState():DoubleArray?
    external fun encounter(): DoubleArray?
    external fun encounterRoster(): DoubleArray?
    external fun encounterPoseHeading(): DoubleArray?
    external fun encounterPoseSupport(): Double
    external fun encounterLivePose(): DoubleArray?
    external fun encounterFocus(op:Int):Int
    external fun encounterCommand(op:Int,mana:Int):Boolean
    external fun skillCommand(mana:Int,last:Boolean,blocks:IntArray):Boolean
    external fun aimedSkill(mana:Int,last:Boolean,blocks:IntArray,x:Int,y:Int,z:Int,assist:Boolean):Boolean
    external fun aimInput(x:Int,y:Int,z:Int,assist:Boolean):Boolean
    external fun aimState():DoubleArray?
    external fun save(): String?
    external fun restore(value: String): Boolean
    external fun contacts(): DoubleArray?
    external fun poseAction(): DoubleArray?
    external fun presentationFloor(x:Double,z:Double,maximum:Double):Double
    external fun limb(data: DoubleArray): DoubleArray?
    external fun viewDirection(yaw:Double,right:Double,forward:Double): DoubleArray?
    external fun camera(yaw:Double,pitch:Double,aspect:Double,dt:Double): DoubleArray?
    external fun vertices(): FloatArray
    external fun error(): String
    external fun close()
}
private data class Move(val x:Double=0.0,val z:Double=0.0)
private class Controls {
    @Volatile var move=Move()
    @Volatile var gestureMove=Move()
    @Volatile var run=false
    @Volatile var yaw=0.0
    @Volatile var pitch=-.4
    @Volatile var aimAssist=true
    // Native view mapping is shared with Web. Call from the serialized GL
    // thread; the returned axes are world X/Z, not the forward-positive command.
    fun worldMove():DoubleArray {
        val m=move;val g=gestureMove
        return Native.viewDirection(yaw,m.x+g.x,m.z+g.z)?:error("Invalid view input")
    }
    fun aim(held:Boolean):IntArray {
        val m=worldMove();val n=hypot(m[0],m[1])
        if(held&&n>.3)return intArrayOf((m[0]/n*1e6).roundToInt(),0,(m[1]/n*1e6).roundToInt())
        val a=(pitch+.4).coerceIn(-1.2,1.2);val cp=cos(a)
        val f=Native.viewDirection(yaw,0.0,1.0)?:error("Invalid view heading")
        return intArrayOf((f[0]*cp*1e6).roundToInt(),(sin(a)*1e6).roundToInt(),(f[1]*cp*1e6).roundToInt())
    }
    val jump=AtomicBoolean(false)
}
class AuthorityActivity: Activity() {
    private lateinit var gl:GLSurfaceView
    private val controls=Controls()
    private var sceneRenderer:SliceRenderer?=null
    override fun onCreate(state:Bundle?) {
        super.onCreate(state)
        val root=FrameLayout(this)
        val status=TextView(this).apply { text="Loading original V10 model / C++ authority…";setTextColor(-1);setPadding(16,8,16,8);setBackgroundColor(0xAA17221D.toInt()) }
        val mode=intent.getStringExtra("sceneMode")?:if(intent.getBooleanExtra("motionLab",false))"lab" else "v10"
        val lab=mode=="lab";val starter=mode=="starter";val town=mode=="town";val wand=mode=="encounter-wand";val group=mode=="encounter-group"||wand;val armedPose=mode=="encounter-pose-live-equipped";val livePose=armedPose||mode=="encounter-pose-live";val fullPose=mode=="encounter-pose-full"||livePose;val pose=mode=="encounter-pose"||fullPose;val encounter=mode=="encounter"||group||pose
        val renderer=SliceRenderer(assets,controls,mode,intent.getBooleanExtra("profilePose",false)){s->runOnUiThread{status.text=s}};sceneRenderer=renderer
        gl=GLSurfaceView(this).apply {
            setEGLContextClientVersion(3);setEGLConfigChooser(8,8,8,8,24,0)
            preserveEGLContextOnPause=true;setRenderer(renderer)
        }
        var dragX=0f;var dragY=0f;var lookId=-1;var moveId=-1;var moveX=0f;var moveY=0f
        val density=resources.displayMetrics.density
        gl.setOnTouchListener { v,e ->
            when(e.actionMasked){
                MotionEvent.ACTION_DOWN,MotionEvent.ACTION_POINTER_DOWN->{
                    val i=e.actionIndex;val id=e.getPointerId(i)
                    if(e.getX(i)<v.width*.5&&moveId<0){moveId=id;moveX=e.getX(i);moveY=e.getY(i);controls.gestureMove=Move()}
                    else if(lookId<0){lookId=id;dragX=e.getX(i);dragY=e.getY(i)}
                    true
                }
                MotionEvent.ACTION_MOVE->{
                    val m=e.findPointerIndex(moveId)
                    if(m>=0){val dx=(e.getX(m)-moveX)/density;val dy=(e.getY(m)-moveY)/density
                        val len=hypot(dx.toDouble(),dy.toDouble());val gain=if(len>0)((len-5)/39).coerceIn(0.0,1.0)/len else 0.0
                        controls.gestureMove=Move(dx*gain,-dy*gain)
                    }
                    val l=e.findPointerIndex(lookId)
                    if(l>=0){
                        controls.yaw-=(e.getX(l)-dragX)*.006;controls.pitch=(controls.pitch-(e.getY(l)-dragY)*.006).coerceIn(-1.53,1.53)
                        dragX=e.getX(l);dragY=e.getY(l)
                        if(encounter)gl.queueEvent{val a=controls.aim(false);Native.aimInput(a[0],a[1],a[2],controls.aimAssist)}
                    };true
                }
                MotionEvent.ACTION_UP,MotionEvent.ACTION_POINTER_UP->{val id=e.getPointerId(e.actionIndex);if(id==moveId){moveId=-1;controls.gestureMove=Move()};if(id==lookId)lookId=-1;true}
                MotionEvent.ACTION_CANCEL->{moveId=-1;lookId=-1;controls.gestureMove=Move();true}
                else->true
            }
        }
        root.addView(gl,FrameLayout.LayoutParams(-1,-1))
        root.addView(status,FrameLayout.LayoutParams(-1,-2,Gravity.TOP))
        val pad=TextView(this).apply {
            text="MOVE";gravity=Gravity.CENTER;setTextColor(-1);setBackgroundColor(0x88495A50.toInt())
            setOnTouchListener { v,e ->
                when(e.actionMasked){
                    MotionEvent.ACTION_DOWN,MotionEvent.ACTION_MOVE->{
                        val x=(e.x/v.width*2-1).toDouble();val z=(1-e.y/v.height*2).toDouble()
                        val d=hypot(x,z).coerceAtLeast(1.0);controls.move=Move(x/d,z/d);true
                    }
                    MotionEvent.ACTION_UP,MotionEvent.ACTION_CANCEL->{controls.move=Move();true}
                    else->true
                }
            }
        }
        val size=(144*resources.displayMetrics.density).toInt()
        root.addView(pad,FrameLayout.LayoutParams(size,size,Gravity.LEFT or Gravity.BOTTOM))
        val buttons=LinearLayout(this).apply{orientation=LinearLayout.VERTICAL}
        buttons.addView(Button(this).apply{text="Run";setOnClickListener{controls.run=!controls.run;text=if(controls.run)"Walk" else "Run"}})
        buttons.addView(Button(this).apply{text="Jump";setOnClickListener{controls.jump.set(true)}})
        val storage=AtomicFile(File(filesDir,if(wand)"authority-encounter-wand-v1.save" else if(group)"authority-encounter-group-v1.save" else if(pose)if(armedPose)"authority-encounter-pose-live-equipped-v1.save" else if(livePose)"authority-encounter-pose-live-v1.save" else if(fullPose)"authority-encounter-pose-full-v1.save" else "authority-encounter-pose-v1.save" else if(encounter)"authority-encounter-v1.save" else if(town)"authority-town-v9.save" else if(starter)"authority-starter-v1.save" else if(lab)"authority-lab-v1.save" else "authority-preview-v1.save"))
        buttons.addView(Button(this).apply{text=if(wand)"Blacksmith" else if(group)"Wand encounter" else if(pose)if(armedPose)"Combat group" else if(livePose)"Equipped live pose" else if(fullPose)"Live pose encounter" else "Full-body pose encounter" else if(encounter)"Source pose encounter" else if(town)"Combat encounter" else if(starter)"Town corridor" else if(lab)"Starter terrain" else "Motion lab";setOnClickListener{intent.putExtra("sceneMode",if(wand)"v10" else if(group)"encounter-wand" else if(pose)if(armedPose)"encounter-group" else if(livePose)"encounter-pose-live-equipped" else if(fullPose)"encounter-pose-live" else "encounter-pose-full" else if(encounter)"encounter-pose" else if(town)"encounter" else if(starter)"town" else if(lab)"starter" else "lab");recreate()}})
        if(encounter){
            if(wand)for((fragment,label) in listOf(2 to "Nova (25 MP)",3 to "Thunder (25 MP)")){
                buttons.addView(Button(this).apply{text=label;setOnClickListener{gl.queueEvent{
                    val a=controls.aim(true)
                    // Capture actual command-time authority rather than an
                    // asynchronously published HUD eligibility sample.
                    val state=Native.state()
                    val reaction=Native.reactionState()
                    val accepted=Native.aimedSkill(25,false,intArrayOf(fragment,100,1,4,4,0,0),a[0],a[1],a[2],controls.aimAssist)
                    val blocked=reaction!=null&&state!=null&&(reaction[3]>0||(reaction[0]>0&&state[8]==0.0))
                    renderer.message="$label "+(if(accepted)"accepted" else if(blocked)"blocked by reaction" else "rejected")+" [cast@"+(state?.get(3)?.toLong()?:-1)+"]"
                }}})
            }
            buttons.addView(Button(this).apply{text="Aimed combo";setOnClickListener{gl.queueEvent{
                val a=controls.aim(true)
                renderer.message=if(Native.aimedSkill(0,false,intArrayOf(1,50,1,4,3,0,0,1,50,1,3,5,1,0),a[0],a[1],a[2],controls.aimAssist))"Aimed accepted" else "Aimed rejected"
            }}})
            buttons.addView(Button(this).apply{text="Aim assist: On";setOnClickListener{
                controls.aimAssist=!controls.aimAssist;text=if(controls.aimAssist)"Aim assist: On" else "Aim assist: Off"
                gl.queueEvent{val a=controls.aim(false);Native.aimInput(a[0],a[1],a[2],controls.aimAssist)}
            }})
            buttons.addView(Button(this).apply{text="Dodge";setOnClickListener{gl.queueEvent{
                val m=controls.worldMove()
                val dir=if(hypot(m[0],m[1])>.3)m else Native.viewDirection(controls.yaw,0.0,-1.0)?:error("Invalid view heading")
                renderer.message=if(Native.dodge((dir[0]*1000).roundToInt(),(-dir[1]*1000).roundToInt()))"Dodge requested" else "Dodge rejected"
            }}})
            if(group)buttons.addView(Button(this).apply{text="Focused thrust (40 MP)";setOnClickListener{gl.queueEvent{renderer.message=if(Native.skillCommand(40,false,intArrayOf(1,100,1,4,5,0,0)))"Focused accepted" else "Focused rejected"}}})
            buttons.addView(Button(this).apply{text="Composite thrust";setOnClickListener{gl.queueEvent{renderer.message=if(Native.skillCommand(7,false,intArrayOf(1,50,1,4,3,0,0,1,50,1,3,5,1,0)))"Composite accepted" else "Composite rejected"}}})
            for((label,op,mana) in listOf(Triple("Thrust",1,0),Triple("Mana thrust",1,4),Triple("Collect loot",2,0))){
                buttons.addView(Button(this).apply{text=label;setOnClickListener{gl.queueEvent{renderer.message=if(Native.encounterCommand(op,mana))"Action accepted" else "Action rejected"}}})
            }
        }
        if(town)buttons.addView(Button(this).apply{text="Interact";setOnClickListener{
            gl.queueEvent{val id=Native.nearby();val result=Native.interact(id);if(result!=null)renderer.message="Interacted: $id";runOnUiThread{
                if(result!=null)android.app.AlertDialog.Builder(this@AuthorityActivity).setMessage(result).setPositiveButton("Close",null).show()
                else Toast.makeText(this@AuthorityActivity,"No nearby facility or resident",Toast.LENGTH_SHORT).show()
            }}
        }})
        if(town){
            val itemDefs=org.json.JSONObject(assets.open("town/scene.json").bufferedReader().use{it.readText()}).getJSONObject("economy").getJSONArray("items")
            val names=(0 until itemDefs.length()).associate{it+1 to itemDefs.getJSONObject(it).getString("name")}
            buttons.addView(Button(this).apply{text="Gather";setOnClickListener{
                gl.queueEvent{
                    val data=Native.gatherState()?.let{org.json.JSONObject(it)}
                    val id=data?.optInt("gather")?:0
                    renderer.message=if(id!=0&&Native.economyCommand(data!!.getInt("revision"),1,id,0,0,0))"Gathered" else "No available gather node"
                }
            }})
            buttons.addView(Button(this).apply{text="Inventory / Trade";setOnClickListener{
                gl.queueEvent{
                    val data=Native.economy()?.let{org.json.JSONObject(it)}?:return@queueEvent
                    val offers=data.getJSONArray("offers");val rows=data.getJSONArray("lots");val labels=ArrayList<String>();val actions=ArrayList<IntArray?>()
                    for(i in 0 until rows.length()){
                        val r=rows.getJSONArray(i);val id=r.getInt(0);val owner=r.getInt(1);val item=r.getInt(2)
                        val label=(names[item]?:item.toString())+" ×"+r.getInt(4)+" · Q"+r.getInt(3)
                        var shown=false
                        for(k in 0 until offers.length()){
                            val o=offers.getJSONArray(k);val npc=o.getInt(0);val buying=owner!=1
                            val price=if(buying)o.getInt(2) else o.getInt(3)
                            if(o.getInt(1)!=item||o.getInt(4)==0||price==0||(buying&&npc!=owner))continue
                            labels.add(label+(if(buying)" · Buy " else " · Sell ")+price)
                            actions.add(intArrayOf(data.getInt("revision"),if(buying)2 else 3,npc,id,1,price));shown=true
                        }
                        if(!shown&&owner==1){labels.add(label);actions.add(null)}
                    }
                    val knowledge=data.optJSONArray("knowledge")
                    if(knowledge!=null)for(i in 0 until knowledge.length()){
                        val k=knowledge.getJSONArray(i)
                        labels.add("Field knowledge · "+(names[k.getInt(0)]?:k.getInt(0).toString())+" · "+k.getLong(1)+" harvests · yield "+k.getInt(2)+"–"+k.getInt(3)+" · regrowth "+(k.getLong(4)/60)+"s")
                        actions.add(null)
                    }
                    if(labels.isEmpty()){labels.add("No items");actions.add(null)}
                    runOnUiThread{android.app.AlertDialog.Builder(this@AuthorityActivity).setTitle("Silver "+data.getInt("silver")+" · Inventory / Trade").setItems(labels.toTypedArray()){_,i->
                        val a=actions[i];if(a!=null)gl.queueEvent{renderer.message=if(Native.economyCommand(a[0],a[1],a[2],a[3],a[4],a[5]))"Trade complete" else "Trade rejected"}
                    }.setNegativeButton("Close",null).show()}
                }
            }})
        }
        buttons.addView(Button(this).apply{text="Save";setOnClickListener{
            gl.queueEvent{
                var stream:java.io.FileOutputStream?=null
                try{
                    val data=Native.save()?:error("No session")
                    val output=storage.startWrite();stream=output
                    output.write(data.toByteArray(Charsets.UTF_8));storage.finishWrite(output);stream=null
                    val command=renderer.message
                    renderer.message=if(command.startsWith("Nova (25 MP)")||command.startsWith("Thunder (25 MP)"))"Saved; $command" else "Saved"
                }catch(e:Exception){stream?.let{storage.failWrite(it)};renderer.message="Save failed: "+e.message}
            }
        }})
        buttons.addView(Button(this).apply{text="Load";setOnClickListener{
            gl.queueEvent{
                try{
                    val restored=Native.restore(storage.openRead().use{it.readBytes().toString(Charsets.UTF_8)})
                    if(restored)renderer.resetPresentation()
                    renderer.message=if(restored)"Restored" else "Incompatible save"
                }
                catch(e:Exception){renderer.message="Load failed: "+e.message}
            }
        }})
        root.addView(buttons,FrameLayout.LayoutParams(-2,-2,Gravity.RIGHT or Gravity.BOTTOM))
        setContentView(root)
    }
    override fun onPause(){controls.move=Move();controls.gestureMove=Move();controls.jump.set(false);gl.onPause();super.onPause()}
    override fun onResume(){super.onResume();gl.onResume()}
    override fun onDestroy(){sceneRenderer?.close();Native.close();super.onDestroy()}
}
private class SliceRenderer(private val assets:AssetManager,private val controls:Controls,private val mode:String,private val profilePose:Boolean,private val status:(String)->Unit):GLSurfaceView.Renderer {
    private val starter=mode=="starter"
    private val lab=mode=="lab"
    private val town=mode=="town"
    private val wand=mode=="encounter-wand"
    private val group=mode=="encounter-group"||wand
    private val armedPose=mode=="encounter-pose-live-equipped"
    private val livePose=armedPose||mode=="encounter-pose-live"
    private val fullPose=mode=="encounter-pose-full"||livePose
    private val pose=mode=="encounter-pose"||fullPose
    private val encounter=mode=="encounter"||group||pose
    private val world=lab||starter||town||encounter
    private var enemy:EncounterPresentation?=null
    private var aspect=1.0
    private var program=0;private var vao=0;private var vbo=0
    private var townChunks:TownChunks?=null
    fun close(){townChunks?.close()}
    private var room=DoubleArray(0);private var detailIds=IntArray(0)
    private var detailVao=0;private var detailVbo=0;private var detailCount=0;private var detailMode=0;private var detailLastUsed=0L
    private var studio:StudioPresentation?=null
    private var unarmedStudio:StudioPresentation?=null
    private var equippedStudio:StudioPresentation?=null
    private var sword:PlayerEquipmentPresentation?=null
    private var equipmentJson:String?=null
    private var equippedRecord=0L
    private val residentModels=mutableMapOf<Int,StudioPresentation>()
    private var nextResidentUpdate=0L
    private var nextGatherUpdate=0L
    private var gatherNodes=emptyList<DoubleArray>()
    private var residents=emptyList<DoubleArray>()
    private var visibleResidents=0
    private var sceneCount=0;private var markerCount=0
    private var ready=false
    private var firstFrame=true
    private var sessionReady=false
    var message=""
    private var previous=0L;private var acc=0.0;private var nextStatus=0L
    private var p=doubleArrayOf(0.0,0.0,6.0,0.0,0.0)
    private var priorPose:DoubleArray?=null
    fun resetPresentation(){priorPose=null;acc=0.0;studio?.resetPresentation();enemy?.resetLiveEvidence();sword?.resetEvidence();equipmentJson=null}
    private val projection=FloatArray(16);private val view=FloatArray(16);private val mvp=FloatArray(16);private val markerMvp=FloatArray(16)
    private fun shader(type:Int,source:String):Int{
        val id=GL.glCreateShader(type);GL.glShaderSource(id,source);GL.glCompileShader(id)
        val ok=IntArray(1);GL.glGetShaderiv(id,GL.GL_COMPILE_STATUS,ok,0);check(ok[0]!=0){GL.glGetShaderInfoLog(id)};return id
    }
    override fun onSurfaceCreated(g:GL10?,config:EGLConfig?){
        ready=false;firstFrame=true;previous=0;resetPresentation()
        try{
            fun read(name:String)=assets.open(name).use{it.readBytes()}
            detailVao=0;detailVbo=0;detailCount=0;detailMode=0;detailLastUsed=0L
            if(town){if(townChunks==null)townChunks=TownChunks(assets,org.json.JSONArray(read("town/chunks.json").toString(Charsets.UTF_8))) else townChunks?.resetContext()}
            if(town){val d=org.json.JSONObject(read("town/interior.json").toString(Charsets.UTF_8));val pos=d.getJSONArray("position");val half=d.getJSONArray("halfSize");room=doubleArrayOf(pos.getDouble(0),pos.getDouble(1),pos.getDouble(2),d.getDouble("yaw"),half.getDouble(0),half.getDouble(1),half.getDouble(2));val ids=d.getJSONArray("nodeIndices");detailIds=IntArray(ids.length()){ids.getInt(it)}}
            if(!sessionReady){val rng=SecureRandom();check(Native.init(read(if(world)"$mode/scene.txt" else "scene.txt"),read(if(world)"$mode/world.glb" else "blacksmith.glb"),rng.nextInt(),rng.nextInt(),detailIds)){Native.error()};sessionReady=true}
            val original=Native.vertices();check(original.size>(if(lab)300 else 6000)&&original.size%18==0)
            val extra=ArrayList<Float>()
            fun vertex(x:Float,y:Float,z:Float,r:Float,gc:Float,b:Float){extra.addAll(listOf(x,y,z,r,gc,b))}
            val ground=floatArrayOf(-30f,-.01f,-30f,30f,-.01f,-30f,30f,-.01f,30f,-30f,-.01f,-30f,30f,-.01f,30f,-30f,-.01f,30f)
            if(!world)for(i in ground.indices step 3)vertex(ground[i],ground[i+1],ground[i+2],.36f,.43f,.32f)
            sceneCount=original.size/6+(if(world)0 else 6)
            fun point(i:Int,y:Float){val a=i*2*PI/24;vertex((cos(a)*.35).toFloat(),y,(sin(a)*.35).toFloat(),1f,.8f,.28f)}
            for(i in 0 until 24){point(i,0f);point(i+1,0f);point(i,1.72f);point(i+1,1.72f);if(i%6==0){point(i,0f);point(i,1.72f)}}
            markerCount=extra.size/6-(if(world)0 else 6)
            val bytes=(original.size+extra.size)*4
            val buf=ByteBuffer.allocateDirect(bytes).order(ByteOrder.nativeOrder()).asFloatBuffer()
            buf.put(original);for(f in extra)buf.put(f);buf.flip()
            val vs=shader(GL.GL_VERTEX_SHADER,"#version 300 es\nlayout(location=0) in vec3 pos;layout(location=1) in vec3 col;uniform mat4 mvp;out vec3 v;out vec3 w;void main(){v=col;w=pos;gl_Position=mvp*vec4(pos,1.);}")
            val fs=shader(GL.GL_FRAGMENT_SHADER,"#version 300 es\nprecision mediump float;in vec3 v;in vec3 w;uniform int diagnostic;out vec4 frag;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w)));float l=diagnostic==1?1.:.48+.52*abs(dot(n,normalize(vec3(.5,.8,.3))));frag=vec4(pow(clamp(v*l,0.,1.),vec3(.4545)),1.);}")
            program=GL.glCreateProgram();GL.glAttachShader(program,vs);GL.glAttachShader(program,fs);GL.glLinkProgram(program)
            val ok=IntArray(1);GL.glGetProgramiv(program,GL.GL_LINK_STATUS,ok,0);check(ok[0]!=0){GL.glGetProgramInfoLog(program)}
            GL.glDeleteShader(vs);GL.glDeleteShader(fs)
            GL.glGenVertexArrays(1,ok,0);vao=ok[0];GL.glGenBuffers(1,ok,0);vbo=ok[0]
            GL.glBindVertexArray(vao);GL.glBindBuffer(GL.GL_ARRAY_BUFFER,vbo);GL.glBufferData(GL.GL_ARRAY_BUFFER,bytes,buf,GL.GL_STATIC_DRAW)
            GL.glEnableVertexAttribArray(0);GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0)
            GL.glEnableVertexAttribArray(1);GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12)
            GL.glEnable(GL.GL_DEPTH_TEST);GL.glClearColor(.60f,.69f,.67f,1f)
            val poseData=if(world)read("lab/studio-preview.bin") else null
            studio=poseData?.let{StudioPresentation(it).apply{this.profilePose=this@SliceRenderer.profilePose}}
            unarmedStudio=studio
            equippedStudio=if(armedPose)StudioPresentation(read("$mode/studio-equipped-preview.bin")).apply{this.profilePose=this@SliceRenderer.profilePose} else null
            sword=if(armedPose)PlayerEquipmentPresentation(read("$mode/training-sword-hand.bin")) else null
            equipmentJson=null;equippedRecord=0L
            enemy=if(encounter)EncounterPresentation(read(if(pose)"$mode/enemy.bin" else "encounter/enemy.bin"),if(pose)45 else 24) else null
            residentModels.clear();nextResidentUpdate=0L
            if(town){
                val r=Native.targets()?:error("Missing town targets")
                residents=(0 until r[0].toInt()).map{r.copyOfRange(1+9*it,10+9*it)}.filter{it[1]==4.0}
            }
            p=Native.state()?:error(Native.error());priorPose=p;ready=true
        }catch(e:Exception){Native.close();sessionReady=false;status("Authority initialization failed: "+e.message)}
    }
    private fun drawInterior(now:Long){
        if(!town)return
        detailMode=Native.interior(room,detailMode!=0)
        if(detailMode==0){
            if(detailVao!=0&&now-detailLastUsed>=60_000_000_000L){
                GL.glDeleteVertexArrays(1,intArrayOf(detailVao),0);GL.glDeleteBuffers(1,intArrayOf(detailVbo),0);detailVao=0;detailVbo=0;detailCount=0
            };return
        }
        detailLastUsed=now
        if(detailVao==0){
            val data=Native.detailVertices();require(data.isNotEmpty()&&data.size%18==0)
            val buf=ByteBuffer.allocateDirect(data.size*4).order(ByteOrder.nativeOrder()).asFloatBuffer();buf.put(data);buf.flip()
            val out=IntArray(1);GL.glGenVertexArrays(1,out,0);detailVao=out[0];GL.glBindVertexArray(detailVao)
            GL.glGenBuffers(1,out,0);detailVbo=out[0];GL.glBindBuffer(GL.GL_ARRAY_BUFFER,detailVbo);GL.glBufferData(GL.GL_ARRAY_BUFFER,data.size*4,buf,GL.GL_STATIC_DRAW)
            GL.glEnableVertexAttribArray(0);GL.glVertexAttribPointer(0,3,GL.GL_FLOAT,false,24,0)
            GL.glEnableVertexAttribArray(1);GL.glVertexAttribPointer(1,3,GL.GL_FLOAT,false,24,12);detailCount=data.size/6
        }
        GL.glBindVertexArray(detailVao);GL.glDrawArrays(GL.GL_TRIANGLES,0,detailCount);GL.glBindVertexArray(vao)
    }
    override fun onSurfaceChanged(g:GL10?,w:Int,h:Int){GL.glViewport(0,0,w,h);aspect=w.toDouble()/max(1,h);Matrix.perspectiveM(projection,0,52f,w.toFloat()/max(1,h),.05f,if(starter||town)320f else 100f)}
    override fun onDrawFrame(g:GL10?){
        if(!ready)return
        val current=Native.state()?:return
        if(current[3]!=p[3]||!current.copyOfRange(0,3).contentEquals(p.copyOfRange(0,3)))resetPresentation()
        p=current;if(priorPose==null)priorPose=p
        val now=System.nanoTime();val frameDt=min(.05,if(previous==0L)0.0 else (now-previous)/1e9);acc=min(.1,acc+if(previous==0L)0.0 else (now-previous)/1e9);previous=now
        while(acc>=1.0/60){
            val m=controls.worldMove();val next=Native.step((m[0]*1000).roundToInt(),(-m[1]*1000).roundToInt(),controls.run,controls.jump.getAndSet(false))
            if(next==null){ready=false;status(Native.error());return};priorPose=p;p=next;acc-=1.0/60
        }
        val x=p[0].toFloat();val y=p[1].toFloat();val z=p[2].toFloat()
        val camera=Native.camera(controls.yaw,controls.pitch,aspect,frameDt)?:return
        Matrix.setLookAtM(view,0,camera[0].toFloat(),camera[1].toFloat(),camera[2].toFloat(),camera[3].toFloat(),camera[4].toFloat(),camera[5].toFloat(),0f,1f,0f);Matrix.multiplyMM(mvp,0,projection,0,view,0)
        GL.glClear(GL.GL_COLOR_BUFFER_BIT or GL.GL_DEPTH_BUFFER_BIT);GL.glUseProgram(program);GL.glBindVertexArray(vao)
        val loc=GL.glGetUniformLocation(program,"mvp");val mode=GL.glGetUniformLocation(program,"diagnostic")
        GL.glUniform1i(mode,0);GL.glUniformMatrix4fv(loc,1,false,mvp,0);GL.glDrawArrays(GL.GL_TRIANGLES,0,sceneCount)
        drawInterior(now)
        townChunks?.let{it.draw(p[0],p[2]);GL.glBindVertexArray(vao);if(it.error.isNotEmpty())message=it.error}
        val combat=if(encounter)Native.encounter() else null
        val dodge=if(encounter)Native.dodgeState() else null
        val reaction=if(encounter)Native.reactionState() else null
        val aim=if(encounter)Native.aimState() else null
        if(armedPose){
            val raw=Native.playerEquipment()?:error("Missing authority equipment projection")
            if(raw!=equipmentJson){
                val rows=org.json.JSONArray(raw);equippedRecord=0L
                for(i in 0 until rows.length()){
                    val row=rows.getJSONArray(i)
                    if(row.getInt(0)==1&&row.getString(2)=="training_sword"&&!row.getBoolean(3))equippedRecord=row.getLong(1)
                }
                equipmentJson=raw
            }
            val selected=if(equippedRecord>0)equippedStudio else unarmedStudio
            if(studio!==selected){studio=selected;studio?.resetPresentation()}
        }
        if(camera[7]==0.0){if(studio!=null)studio!!.draw(mvp,p,frameDt,if(p[12]>0)Native.contacts() else null,(if(aim!=null&&aim[0]>0&&aim[7]!=1.0)-1.0 else combat?.get(8)?:-1.0),aim?.takeIf{it[0]>0}?.let{atan2(it[2],it[4])}?:combat?.takeIf{it[8]>=0}?.let{atan2(it[5]-p[0],it[7]-p[2])},if(p[12]>0)Native.poseAction() else null,priorPose,(acc*60).coerceIn(0.0,1.0),true) else {mvp.copyInto(markerMvp);Matrix.translateM(markerMvp,0,x,y,z);GL.glUniform1i(mode,1);GL.glUniformMatrix4fv(loc,1,false,markerMvp,0);GL.glDrawArrays(GL.GL_LINES,sceneCount,markerCount)}}
        if(armedPose&&equippedRecord>0&&camera[7]==0.0&&p[10]==0.0&&p[11]==0.0&&p[12]==0.0){
            studio?.rightHandMatrix?.let{hand->
                GL.glUseProgram(program);GL.glUniform1i(mode,0)
                sword?.draw(mvp,hand,combat!=null&&combat[8]>=0.0&&(aim==null||aim[0]==0.0||aim[7]==1.0),p[3].toLong(),loc)
            }
        }
        val roster=if(combat!=null)Native.encounterRoster() else null
        var living=0;var pendingDrops=0;var dropX=0.0;var dropZ=0.0;var enemyTotalHp=0.0
        if(combat!=null&&roster!=null){
            val focus=Native.encounterFocus(1);val drop=Native.encounterFocus(2)
            GL.glUseProgram(program)
            for(i in 0 until roster[0].toInt()){
                val j=1+11*i;val id=roster[j].toInt()
                val hp=roster[j+1];val ex=roster[j+3];val ey=roster[j+4];val ez=roster[j+5];val phase=roster[j+6];val collected=roster[j+7]!=0.0
                enemyTotalHp+=hp;if(hp>0)living++ else if(!collected)pendingDrops++
                if(id==drop){dropX=ex;dropZ=ez}
                GL.glUniform1i(mode,0);enemy?.draw(mvp,p,id,hp,ex,ey+(if(fullPose&&phase>=0)Native.encounterPoseSupport() else 0.0),ez,phase,frameDt,loc,if(pose)Native.encounterPoseHeading() else null,if(livePose)Native.encounterLivePose() else null)
                if((hp==0.0&&!collected)||(id==focus&&combat[8] in 0.50..0.67)||phase in 0.20..0.40){
                    GL.glBindVertexArray(vao);GL.glUniform1i(mode,1);mvp.copyInto(markerMvp);Matrix.translateM(markerMvp,0,ex.toFloat(),ey.toFloat(),ez.toFloat());Matrix.scaleM(markerMvp,0,.8f,.06f,.8f);GL.glUniformMatrix4fv(loc,1,false,markerMvp,0);GL.glDrawArrays(GL.GL_LINES,sceneCount,markerCount)
                }
            }
        }
        visibleResidents=0
        if(town){
            if(now>=nextGatherUpdate){
                val data=Native.gatherState()?.let{org.json.JSONObject(it)}?.getJSONArray("nodes")
                gatherNodes=if(data==null)emptyList() else (0 until data.length()).map{data.getJSONArray(it)}.filter{it.getInt(5)>0}.map{doubleArrayOf(it.getDouble(2)/1000,it.getDouble(3)/1000,it.getDouble(4)/1000)}
                nextGatherUpdate=now+200_000_000L
            }
            GL.glUseProgram(program);GL.glBindVertexArray(vao);GL.glUniform1i(mode,1)
            for(n in gatherNodes){mvp.copyInto(markerMvp);Matrix.translateM(markerMvp,0,n[0].toFloat(),n[1].toFloat(),n[2].toFloat());Matrix.scaleM(markerMvp,0,.5f,.25f,.5f);GL.glUniformMatrix4fv(loc,1,false,markerMvp,0);GL.glDrawArrays(GL.GL_LINES,sceneCount,markerCount)}
            GL.glUniform1i(mode,0);GL.glUniformMatrix4fv(loc,1,false,mvp,0);
            val rows=Native.targets()?:doubleArrayOf(0.0)
            residents=(0 until rows[0].toInt()).map{rows.copyOfRange(1+9*it,10+9*it)}.filter{it[1]==4.0&&it[8]>0}
            // Resident models have independent poses. Only four near models
            // occupy GL buffers; hysteresis avoids churn at the boundary.
            val near=residents.filter{hypot(it[2]-p[0],it[4]-p[2])<(if(residentModels.containsKey(it[0].toInt()))29 else 25)}
                .sortedBy{hypot(it[2]-p[0],it[4]-p[2])-(if(residentModels.containsKey(it[0].toInt()))3 else 0)}.take(4)
            if(now>=nextResidentUpdate){
                val ids=near.map{it[0].toInt()}.toSet()
                for(id in residentModels.keys.toList())if(id !in ids)residentModels.remove(id)?.dispose()
                val missing=near.firstOrNull{!residentModels.containsKey(it[0].toInt())}
                if(missing!=null){
                    val id=missing[0].toInt()
                    try{residentModels[id]=StudioPresentation(assets.open("town/resident-$id.bin").use{it.readBytes()})}
                    catch(e:Exception){message="Resident asset $id: "+e.message}
                }
                nextResidentUpdate=now+200_000_000L
            }
            for(r in near){
                val model=residentModels[r[0].toInt()]?:continue
                val state=doubleArrayOf(r[2],r[3],r[4],p[3],0.0,r[5],0.0,r[6],1.0,100.0,0.0,0.0,0.0)
                model.draw(mvp,state,frameDt,null);visibleResidents++
            }
        }
        if(firstFrame){
            firstFrame=false
            val error=GL.glGetError()
            if(error!=GL.GL_NO_ERROR){ready=false;status("Authority GL draw failed: "+error);return}
        }
        if(now>nextStatus){status(((if(wand)"Original equipped wand group" else if(group)"Original skeletal group" else if(pose)if(armedPose)"Source equipped live pose encounter" else if(livePose)"Source live pose encounter" else if(fullPose)"Source full-body pose encounter" else "Source sampled pose encounter" else if(encounter)"Original skeletal encounter" else if(town)"Original town corridor" else if(starter)"Original starter terrain / V10 plot" else if(lab)"Original motion-lab subset" else "Original V10 geometry")+" / C++ authority / "+(if(p[12]==2.0)"climb" else if(p[12]>0)"mantle" else if(p[11]>0)"slide" else if(p[10]>0)"swim" else "ground/air")+(if(studio!=null)" / Studio 47 bones "+studio!!.meshCount+" meshes / IK "+studio!!.contactCount+" err "+String.format(java.util.Locale.ROOT,"%.3f",studio!!.contactError)+(if(studio!!.rawPose) " / raw pose 1" else "")+String.format(java.util.Locale.ROOT," / posed %d hinge %.8f limit %.8f",studio!!.posedFrames,studio!!.maxHingeError,studio!!.maxHingeLimit)+String.format(java.util.Locale.ROOT," / pivot %d %.6f wrist %d %.6f sole %d %.6f",studio!!.pivotFrames,studio!!.pivotWeight,studio!!.plantedSamples,studio!!.finalWristGap,studio!!.soleSamples,studio!!.finalSoleDepth)+(if(profilePose) " / profile "+studio!!.poseTiming else "")+String.format(java.util.Locale.ROOT," / visual %.6f %.6f %.6f renderY %.6f lean %.6f",studio!!.visualPosition[0],studio!!.visualPosition[1],studio!!.visualPosition[2],studio!!.renderRootY,studio!!.visualLean) else "")+(if(town)" / residents "+visibleResidents+" / nearby "+Native.nearby()+" / interior "+detailMode+" detail "+detailCount+" / chunks "+(townChunks?.count?:0)+"/"+(townChunks?.total?:0)+" wanted "+(townChunks?.wanted?:0)+" loaded "+(townChunks?.loads?:0)+" evicted "+(townChunks?.evictions?:0) else "")+(if(combat!=null)String.format(java.util.Locale.ROOT," / HP %.1f MP %.1f / enemy HP %.1f / enemy pos %.3f %.3f / attack %.0f mana %.0f collect %.0f / loot %.0f / enemy meshes %d / phase %.3f",combat[0],combat[1],combat[3],combat[5],combat[7],combat[11],combat[12],combat[13],combat[10],enemy?.count?:0,combat[8]) else "")+(if(livePose)" / live pose parts "+(enemy?.liveParts?:0)+" / live action frames "+(enemy?.liveActionFrames?:0)+" / live action changes "+(enemy?.liveActionChanges?:0) else "")+(if(armedPose)" / equipment record "+equippedRecord+" / equipment draws "+(sword?.draws?:0)+" / equipment active frames "+(sword?.activeFrames?:0)+" / equipment active changes "+(sword?.activeChanges?:0) else "")+(if(group&&roster!=null)String.format(java.util.Locale.ROOT," / actors %d living %d drops %d drop pos %.3f %.3f",roster[0].toInt(),living,pendingDrops,dropX,dropZ) else "")+(if(dodge!=null)String.format(java.util.Locale.ROOT," / dodge %.0f evade %.0f cooldown %.0f buffer %.0f",dodge[0],dodge[1],dodge[2],dodge[3]) else "")+(if(reaction!=null)String.format(java.util.Locale.ROOT," / reaction %.0f age %.3f locked %.0f",reaction[0],reaction[1],reaction[3]) else "")+(if(aim!=null)String.format(java.util.Locale.ROOT," / aim %.0f target %.0f stage %.0f approach %.0f",aim[0],aim[1],aim[5],aim[6]) else "")+(if(wand&&aim!=null)String.format(java.util.Locale.ROOT," / fragment %.0f total enemy HP %.1f",aim[7],enemyTotalHp) else "")+" | pos %.2f %.2f %.2f | tick %.0f | SP %.1f | %s").format(java.util.Locale.ROOT,x,y,z,p[3],p[9],message));nextStatus=now+250_000_000L}
    }
}
