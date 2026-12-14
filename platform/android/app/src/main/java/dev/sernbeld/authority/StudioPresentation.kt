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
    private data class Mesh(val mode:Int,val palette:Int,val count:Int,val blend:Float,val base:FloatArray,val vao:Int,val vbo:Int,val ebo:Int,val data:FloatArray,val boneMap:IntArray,val reference:FloatArray,val r:FloatArray=FloatArray(47*4),val d:FloatArray=FloatArray(47*4),val pr:FloatArray=FloatArray(47*4),val pd:FloatArray=FloatArray(47*4),val frame:TraversalMath.Frame=TraversalMath.Frame.of(base))
    private val program:Int
    private val uniforms:IntArray
    private val descendants:Array<Array<IntArray>>
    private val meshes:List<Mesh>
    private val clipCount:Int
    private val samples:Int
    private val durations:FloatArray
    private val parents:IntArray
    private val rest:FloatArray
    private val chains:IntArray
    private val handFrames:FloatArray
    private val soles:FloatArray
    private val poseBones:IntArray
    private val poseAxes:Array<Array<DoubleArray>>
    private val limits:Array<Array<DoubleArray>>
    private val soleOffsets:Array<Array<DoubleArray>>
    private val grips:Array<NativeRigPose.Grip>
    private val restPivots:Array<DoubleArray>
    private val restRotations:Array<DoubleArray>
    var rawPose=false;private set
    var profilePose=false
    private val timing=NativePoseTiming()
    val poseTiming:String get()=timing.report()
    var plantedSamples=0;private set
    var finalWristGap=0.0;private set
    var soleSamples=0;private set
    var finalSoleDepth=0.0;private set
    var posedFrames=0;private set
    var maxHingeError=0.0;private set
    var maxHingeLimit=0.0;private set
    var contactCount=0;private set
    var contactError=0.0;private set
    private var phase=0.0
    private var heading=0.0
    private var headingTarget:Double?=null
    private val turn=NativeTurnPose()
    private val turnFeet=arrayOfNulls<NativeTurnPose.Foot>(2)
    var pivotFrames=0;private set
    var pivotWeight=0.0;private set
    private var active=0
    private var transition=1.0
    private var previousTick=-1.0
    private val visual=NativeVisualRoot()
    var visualPosition=DoubleArray(3);private set
    var renderRootY=0.0;private set
    var visualLean=0.0;private set
    private var traversalKey:List<Double>?=null
    private var turnFrom=0.0
    private var reachOffset=DoubleArray(3)
    private val ankleAngle=DoubleArray(2){Double.NaN}
    private val legPoles=arrayOfNulls<DoubleArray>(2)
    private val arms=Array(2){NativeArmPose.Motion()}
    private val gaitFeet=arrayOfNulls<NativeFootSupport.Anchor>(2)
    private val treadFeet=DoubleArray(2){Double.NaN}
    private var actorRotation=TraversalMath.identity()
    private var legLean=0.0;private var legDrop=0.0
    private var legLeanFrom=0.0;private var legDropFrom=0.0
    private var lastVisualRoot:DoubleArray?=null
    private var lastVisualRotation=TraversalMath.identity()
    private var lastLocals:Array<DoubleArray>?=null
    private var lastPelvis=DoubleArray(3)
    private var lastTraversal=false
    private data class Boundary(val offset:DoubleArray,val rotation:DoubleArray?,val locals:Array<DoubleArray>,val pelvis:DoubleArray,val duration:Double,var elapsed:Double=0.0)
    private var boundary:Boundary?=null
    private fun resetContactFit(){for(i in arms.indices)arms[i]=NativeArmPose.Motion();reachOffset.fill(0.0);ankleAngle.fill(Double.NaN);legPoles.fill(null);legLean=0.0;legDrop=0.0;legLeanFrom=0.0;legDropFrom=0.0}
    fun resetPresentation(){rightHandMatrix=null;headingTarget=null;turn.reset();turnFeet.fill(null);pivotFrames=0;pivotWeight=0.0;resetContactFit();plantedSamples=0;finalWristGap=0.0;soleSamples=0;finalSoleDepth=0.0;posedFrames=0;maxHingeError=0.0;maxHingeLimit=0.0;gaitFeet.fill(null);treadFeet.fill(Double.NaN);boundary=null;lastLocals=null;lastVisualRoot=null;lastTraversal=false;visual.reset();traversalKey=null;previousTick=-1.0;phase=0.0;transition=1.0}
    private val world=FloatArray(16);private val model=FloatArray(16)
    val meshCount:Int get()=meshes.size
    var poseSignal=0f;private set
    var rightHandMatrix:FloatArray?=null;private set
    init{
        val magic=ByteArray(8);b.get(magic);require(String(magic,Charsets.US_ASCII)=="SBAV6\u0000\u0000\u0000")
        val n=uint();clipCount=uint();samples=uint();require(uint()==47&&n in 4..12&&clipCount in 8..9&&samples in 16..120)
        durations=floats(clipCount);require(durations.all{it>0})
        parents=IntArray(47){uint()-1};require(parents.all{it in -1..46});rest=floats(47*7);chains=IntArray(12){uint()};require(chains.all{it in 0..46});handFrames=floats(14);soles=floats(2)
        poseBones=IntArray(12){uint()};require(poseBones.all{it in 0..46})
        poseAxes=Array(47){val n=uint();require(n<=4);Array(n){floats(3).map{it.toDouble()}.toDoubleArray()}}
        limits=Array(47){i->Array(poseAxes[i].size){floats(2).map{it.toDouble()}.toDoubleArray()}}
        soleOffsets=Array(2){val n=uint();require(n in 1..6);Array(n){floats(3).map{it.toDouble()}.toDoubleArray()}}
        val gripCount=uint();require(gripCount<=47)
        grips=Array(gripCount){val bone=uint();val side=uint();require(bone in 0..46&&side in 0..1);val v=floats(3);NativeRigPose.Grip(bone,side,v[0].toDouble(),v[1].toDouble(),v[2].toDouble())}
        val vs=shader(GL.GL_VERTEX_SHADER,vertex);val fs=shader(GL.GL_FRAGMENT_SHADER,fragment)
        program=GL.glCreateProgram();GL.glAttachShader(program,vs);GL.glAttachShader(program,fs);GL.glLinkProgram(program)
        val ok=IntArray(1);GL.glGetProgramiv(program,GL.GL_LINK_STATUS,ok,0);check(ok[0]!=0){GL.glGetProgramInfoLog(program)}
        GL.glDeleteShader(vs);GL.glDeleteShader(fs)
        uniforms=arrayOf("mvp","model","mode","linearMix","realQ[0]","dualQ[0]").map{GL.glGetUniformLocation(program,it)}.toIntArray()
        meshes=List(n){
            val mode=uint();val palette=uint();val vertices=uint();val count=uint();val blend=floats(1)[0];val base=floats(16);val boneMap=IntArray(palette){uint()};require(boneMap.all{it in 0..46})
            require(mode in 0..2&&palette in 1..47&&vertices in 3..150000&&count in 3..900000&&count%3==0&&blend in 0f..1f)
            val reference=floats(palette*8)
            val packed=floats(vertices*23);val ib=ByteBuffer.allocateDirect(count*4).order(ByteOrder.nativeOrder()).asIntBuffer()
            repeat(count){val j=uint();require(j<vertices);ib.put(j)};ib.flip()
            val data=floats(clipCount*samples*palette*8)
            GL.glGenVertexArrays(1,ok,0);val vao=ok[0];GL.glBindVertexArray(vao)
            GL.glGenBuffers(1,ok,0);val vbo=ok[0];GL.glBindBuffer(GL.GL_ARRAY_BUFFER,vbo);GL.glBufferData(GL.GL_ARRAY_BUFFER,packed.size*4,buffer(packed),GL.GL_STATIC_DRAW)
            GL.glGenBuffers(1,ok,0);val ebo=ok[0];GL.glBindBuffer(GL.GL_ELEMENT_ARRAY_BUFFER,ebo);GL.glBufferData(GL.GL_ELEMENT_ARRAY_BUFFER,count*4,ib,GL.GL_STATIC_DRAW)
            val sizes=intArrayOf(3,3,1,4,4,4,4);var offset=0
            for(i in sizes.indices){GL.glEnableVertexAttribArray(i);GL.glVertexAttribPointer(i,sizes[i],GL.GL_FLOAT,false,92,offset*4);offset+=sizes[i]}
            Mesh(mode,palette,count,blend,base,vao,vbo,ebo,data,boneMap,reference)
        }
        require(!b.hasRemaining());GL.glBindVertexArray(0)
        descendants=Array(47){root->Array(meshes.size){i->val m=meshes[i];(0 until m.palette).filter{descendant(m.boneMap[it],root)}.toIntArray()}}
        val body=meshes.first{it.mode==0}
        restPivots=Array(47){body.frame.point(values(rest,it*7,3))}
        restRotations=Array(47){TraversalMath.mul(body.frame.rotation,values(rest,it*7+3,4))}
    }
    private fun values(a:FloatArray,i:Int,n:Int)=DoubleArray(n){a[i+it].toDouble()}
    private fun descendant(b:Int,root:Int):Boolean{var i=b;repeat(47){if(i==root)return true;if(i<0)return false;i=parents[i]};return false}
    private fun joint(body:Mesh,id:Int):DoubleArray{
        val r=values(body.pr,id*4,4);val d=values(body.pd,id*4,4)
        return body.frame.point(TraversalMath.transform(r,d,values(rest,id*7,3)))
    }
    private fun jointRotation(body:Mesh,id:Int)=TraversalMath.mul(body.frame.rotation,TraversalMath.mul(values(body.pr,id*4,4),values(rest,id*7+3,4)))
    private fun correct(root:Int,pivot:DoubleArray,rotation:DoubleArray){
        val mth=TraversalMath
        for((index,m) in meshes.withIndex()){
            val entries=descendants[root][index];if(entries.isEmpty())continue
            val localPivot=m.frame.inversePoint(pivot)
            val q=mth.mul(mth.conj(m.frame.rotation),mth.mul(rotation,m.frame.rotation))
            val t=mth.add(localPivot,mth.rotate(q,localPivot),-1.0)
            val translation=doubleArrayOf(t[0]*.5,t[1]*.5,t[2]*.5,0.0)
            for(j in entries){
                val r=mth.mul(q,values(m.pr,j*4,4));val d=mth.mul(q,values(m.pd,j*4,4));val shift=mth.mul(translation,r)
                for(k in 0..3){m.pr[j*4+k]=r[k].toFloat();m.pd[j*4+k]=(d[k]+shift[k]).toFloat()}
            }
        }
    }
    private fun translateBone(root:Int,delta:DoubleArray){
        val mth=TraversalMath
        for((index,m) in meshes.withIndex()){
            val entries=descendants[root][index];if(entries.isEmpty())continue
            val t=TraversalMath.scale(mth.rotate(mth.conj(m.frame.rotation),delta),.5/m.frame.scale)
            val q=doubleArrayOf(t[0],t[1],t[2],0.0)
            for(j in entries){
                val shift=mth.mul(q,values(m.pr,j*4,4))
                for(k in 0..3)m.pd[j*4+k]=(m.pd[j*4+k]+shift[k]).toFloat()
            }
        }
    }
    private fun pelvisLocal(body:Mesh):DoubleArray{
        val pelvis=parents[poseBones[0]]
        if(pelvis<0)return DoubleArray(3)
        val p=parents[pelvis]
        return if(p<0)joint(body,pelvis) else TraversalMath.rotate(TraversalMath.conj(jointRotation(body,p)),TraversalMath.add(joint(body,pelvis),joint(body,p),-1.0))
    }
    private fun authoredBase(raw:NativeTraversalPose,tread:NativeTraversalPose.Tread?){
        val angles=Array(47){DoubleArray(0)}
        val authored=raw.jointAngles(tread)
        for(i in poseBones.indices)angles[poseBones[i]]=authored[i]
        for(g in grips)angles[g.bone]=doubleArrayOf((g.flex*raw.grip(g.side)).coerceIn(g.min,g.max))
        val deltas=NativeRigPose.solve(parents,restPivots,restRotations,poseAxes,angles)
        for(m in meshes)for(j in 0 until m.palette){
            val d=NativeRigPose.palette(deltas[m.boneMap[j]],m.frame,values(m.reference,j*8,8))
            for(k in 0..3){m.pr[j*4+k]=d[k].toFloat();m.pd[j*4+k]=d[k+4].toFloat()}
        }
    }
    private fun localRotation(body:Mesh,id:Int):DoubleArray{
        val m=TraversalMath;val p=parents[id]
        val parent=if(p<0)body.frame.rotation else jointRotation(body,p)
        return m.mul(m.conj(parent),jointRotation(body,id))
    }
    private fun setLocal(body:Mesh,id:Int,q:DoubleArray){
        val m=TraversalMath;val p=parents[id]
        val parent=if(p<0)body.frame.rotation else jointRotation(body,p)
        correct(id,joint(body,id),m.mul(m.mul(parent,q),m.conj(jointRotation(body,id))))
    }
    private fun limitHinge(body:Mesh,id:Int,side:Int,dt:Double,track:Boolean){
        if(poseAxes[id].size!=1)return
        val axis=TraversalMath.unit(poseAxes[id][0]);val range=limits[id][0]
        var target=NativeContactFit.wrap(NativeContactFit.signed(localRotation(body,id),axis)).coerceIn(range[0]*PI/180,range[1]*PI/180)
        if(track){val prior=ankleAngle[side];if(prior.isFinite())target=prior+(target-prior).coerceIn(-8*dt,8*dt);ankleAngle[side]=target}
        setLocal(body,id,NativeContactFit.axisAngle(axis,target))
    }
    private fun solveLeg(body:Mesh,side:Int,target:DoubleArray,poleInput:DoubleArray,orientation:DoubleArray,weight:Double,track:Boolean,dt:Double,minFlex:Double=0.0):Boolean{
        val m=TraversalMath;val a=chains[(side+2)*3];val b=chains[(side+2)*3+1];val c=chains[(side+2)*3+2]
        if(poseAxes[b].size!=1)return false
        val hip=joint(body,a);val delta=m.add(target,hip,-1.0)
        if(m.dot(delta,delta)<1e-8)return false
        val dir=m.unit(delta);var pole=m.add(poleInput,dir,-m.dot(poleInput,dir))
        if(m.dot(pole,pole)<1e-7){val forward=doubleArrayOf(0.0,0.0,1.0);pole=m.add(forward,dir,-m.dot(forward,dir))}
        if(m.dot(pole,pole)<1e-7)return false
        pole=m.unit(pole)
        if(track){pole=NativeContactFit.guidePole(legPoles[side]?.let{m.rotate(m.conj(actorRotation),it)},pole,dir,dt);legPoles[side]=m.rotate(actorRotation,pole)}
        val upper=m.rotate(m.conj(restRotations[a]),m.add(restPivots[b],restPivots[a],-1.0))
        val lower=m.rotate(m.conj(restRotations[b]),m.add(restPivots[c],restPivots[b],-1.0))
        val range=limits[b][0];val lo=max(range[0],max(minFlex,if(track)10.0 else 0.0)).coerceAtMost(range[1])
        val d=NativeContactFit.legDistance(m.norm(upper),m.norm(lower),m.norm(delta),range[1])
        val solution=NativeContactFit.hinge(upper,lower,poseAxes[b][0],lo,range[1],d,localRotation(body,b),dir,pole)?:return false
        val parent=parents[a];val parentQ=if(parent<0)body.frame.rotation else jointRotation(body,parent)
        val hipQ=m.mul(m.conj(parentQ),solution.hip)
        setLocal(body,a,NativeContactFit.slerp(localRotation(body,a),hipQ,weight))
        setLocal(body,b,NativeContactFit.slerp(localRotation(body,b),solution.knee,weight))
        correct(c,joint(body,c),m.mul(orientation,m.conj(jointRotation(body,c))))
        return true
    }
    private data class HandTarget(val wrist:DoubleArray,val orientation:DoubleArray)
    private fun handTarget(raw:NativeTraversalPose,i:Int,c:NativeTraversalPose.Contact):HandTarget{
        val m=TraversalMath;val up=doubleArrayOf(0.0,1.0,0.0)
        val n=c.hold.normal;val lip=c.hold.lip;val sign=if(i==0)-1.0 else 1.0
        val projected=m.unit(m.add(up,n,-n[1]))
        val fingers=m.unit(m.add(m.scale(projected,1-lip),raw.uphill,lip))
        val x=m.scale(n,-sign);val y=m.scale(m.unit(m.add(fingers,x,-m.dot(fingers,x))),-1.0)
        val orientation=m.mul(m.basis(x,y,m.cross(x,y)),values(handFrames,i*7+3,4))
        val palm=m.add(m.add(c.hold.point,n,.018+.011*lip),raw.uphill,.014*lip)
        if(raw.kind==1&&raw.t>.59)palm[1]+=m.ease(.60,.82,raw.t)*.12
        return HandTarget(m.add(palm,m.rotate(orientation,values(handFrames,i*7,3)),-1.0),orientation)
    }
    private fun fitReach(body:Mesh,raw:NativeTraversalPose,origin:DoubleArray,yaw:Double,lean:Double,dt:Double){
        val m=TraversalMath;val q=m.mul(NativeContactFit.axisAngle(doubleArrayOf(0.0,1.0,0.0),yaw),NativeContactFit.axisAngle(doubleArrayOf(1.0,0.0,0.0),lean))
        val up=doubleArrayOf(0.0,1.0,0.0)
        val constraints=(0..1).mapNotNull{i->
            val c=raw.contact(i)?:return@mapNotNull null
            if(c.weight<=0)return@mapNotNull null
            val wrist=handTarget(raw,i,c).wrist
            val a=chains[i*3];val b=chains[i*3+1];val e=chains[i*3+2]
            val shoulder=m.add(origin,m.rotate(q,joint(body,a)))
            val delta=m.add(wrist,shoulder,-1.0);val dx=m.dot(delta,raw.outward);val dy=delta[1]
            val l1=m.norm(m.add(restPivots[b],restPivots[a],-1.0));val l2=m.norm(m.add(restPivots[e],restPivots[b],-1.0))
            NativeContactFit.Reach(dx,dy,sqrt(max(0.0,m.dot(delta,delta)-dx*dx-dy*dy)),NativeContactFit.armDistance(l1,l2,0.0)+.004,NativeContactFit.armDistance(l1,l2,Double.POSITIVE_INFINITY)-.006,c.weight)
        }
        val fit=NativeContactFit.reach(constraints)
        val target=m.add(m.scale(raw.outward,fit[0]),up,fit[1])
        val delta=m.add(target,reachOffset,-1.0);val length=m.norm(delta)
        reachOffset=m.add(reachOffset,delta,if(length>0)min(1.0,3.6*dt/length) else 0.0)
        m.add(origin,reachOffset).copyInto(origin)
    }
    private fun fitLegSupport(body:Mesh,raw:NativeTraversalPose,origin:DoubleArray,yaw:Double,lean:Double,dt:Double):Double{
        val m=TraversalMath
        val yawQ=NativeContactFit.axisAngle(doubleArrayOf(0.0,1.0,0.0),yaw)
        val rotation=m.mul(yawQ,NativeContactFit.axisAngle(doubleArrayOf(1.0,0.0,0.0),lean))
        val across=m.rotate(yawQ,doubleArrayOf(-1.0,0.0,0.0))
        val up=doubleArrayOf(0.0,1.0,0.0)
        fun world(id:Int)=m.add(origin,m.rotate(rotation,joint(body,id)))
        val shoulders=m.scale(m.add(world(chains[0]),world(chains[3])),.5)
        val supports=(0..1).mapNotNull{i->
            val c=raw.contact(i+2)?:return@mapNotNull null
            if(c.weight<=0)return@mapNotNull null
            val h=c.hold;val toes=m.unit(m.add(up,h.normal,-h.normal[1]))
            val ankle=m.add(m.add(h.point,h.normal,.115),toes,-.026)
            val a=chains[(i+2)*3];val b=chains[(i+2)*3+1];val e=chains[(i+2)*3+2]
            NativeContactFit.Support(world(a),ankle,h.surfacePoint,h.normal,m.norm(m.add(restPivots[b],restPivots[a],-1.0)),m.norm(m.add(restPivots[e],restPivots[b],-1.0)),c.weight)
        }
        val fit=NativeContactFit.legFit(supports,shoulders,across)
        val blend=m.ease(0.0,.16,raw.t)
        fun track(v:Double,from:Double,target:Double,rate:Double)=v+(from+(target-from)*blend-v).coerceIn(-rate*dt,rate*dt)
        legLean=track(legLean,legLeanFrom,fit.lean,3.5);legDrop=track(legDrop,legDropFrom,fit.drop,.85)
        val pitch=NativeContactFit.axisAngle(across,-legLean)
        val next=m.add(shoulders,m.rotate(pitch,m.add(origin,shoulders,-1.0)));next[1]-=legDrop;next.copyInto(origin)
        return lean+legLean
    }
    private fun blendBoundary(body:Mesh,raw:NativeTraversalPose?,root:DoubleArray,origin:DoubleArray,rotation:DoubleArray,dt:Double):DoubleArray{
        val m=TraversalMath;val traversing=raw!=null
        if(lastLocals!=null&&lastVisualRoot!=null&&traversing!=lastTraversal){
            boundary=Boundary(m.add(visualPosition,lastVisualRoot!!,-1.0),if(traversing)lastVisualRotation else null,lastLocals!!,lastPelvis.copyOf(),if(traversing){if(raw!!.kind==1).19 else .20}else .26)
        }
        lastTraversal=traversing;lastVisualRoot=root.copyOf()
        var q=rotation
        boundary?.let{b->
            b.elapsed+=dt;val w=1-m.ease(0.0,b.duration,b.elapsed)
            if(w<=0)boundary=null
            else{
                m.add(origin,m.add(m.add(root,b.offset),origin,-1.0),w).copyInto(origin)
                if(b.rotation!=null)q=NativeContactFit.slerp(q,b.rotation,w)
                val locals=Array(47){i->NativeContactFit.slerp(localRotation(body,i),b.locals[i],w)}
                // Parent changes propagate to every descendant; local rotations
                // are captured before the first correction.
                val done=BooleanArray(47)
                fun apply(i:Int){if(done[i])return;if(parents[i]>=0)apply(parents[i]);setLocal(body,i,locals[i]);done[i]=true}
                for(i in 0..46)apply(i)
                val pelvis=parents[poseBones[0]]
                if(pelvis>=0){val p=parents[pelvis];val localDelta=m.scale(m.add(b.pelvis,pelvisLocal(body),-1.0),w);translateBone(pelvis,if(p<0)localDelta else m.rotate(jointRotation(body,p),localDelta))}
            }
        }
        return q
    }
    private fun solveArm(body:Mesh,side:Int,target:DoubleArray,orientation:DoubleArray,pole:DoubleArray,weight:Double,dt:Double){
        val m=TraversalMath
        val a=chains[side*3];val b=chains[side*3+1];val c=chains[side*3+2]
        val before=arrayOf(localRotation(body,a),localRotation(body,b),localRotation(body,c))
        val parent=parents[a];val parentQ=if(parent<0)body.frame.rotation else jointRotation(body,parent)
        val upper=m.rotate(m.conj(restRotations[a]),m.add(restPivots[b],restPivots[a],-1.0))
        val lower=m.rotate(m.conj(restRotations[b]),m.add(restPivots[c],restPivots[b],-1.0))
        val end=joint(body,c)
        val wrist=m.add(end,m.add(target,end,-1.0),weight)
        val handQ=NativeContactFit.slerp(jointRotation(body,c),orientation,weight)
        val range=limits[b][1]
        val solved=NativeArmPose.solve(joint(body,a),wrist,handQ,pole,upper,lower,parentQ,actorRotation,range[0],range[1],arms[side],dt)
        val blend=m.ease(0.0,.55,weight)
        for((i,id) in intArrayOf(a,b,c).withIndex())setLocal(body,id,NativeContactFit.slerp(before[i],listOf(solved.upper,solved.lower,solved.hand)[i],blend))
    }
    private fun applyContacts(f:DoubleArray,origin:DoubleArray,yaw:Double,raw:NativeTraversalPose?,tread:NativeTraversalPose.Tread?,lean:Double,dt:Double){
        val mth=TraversalMath;val body=meshes.first{it.mode==0}
        val inverseYaw=mth.conj(actorRotation)
        fun local(p:DoubleArray)=mth.rotate(inverseYaw,mth.add(p,origin,-1.0))
        fun dir(p:DoubleArray)=mth.rotate(inverseYaw,p)
        val outward=dir(doubleArrayOf(f[2],0.0,f[3]));val up=dir(doubleArrayOf(0.0,1.0,0.0));val across=dir(doubleArrayOf(f[3],0.0,-f[2]))
        for(i in 0..3){
            val at=4+i*7
            val r=raw?.contact(i)
            if(raw!=null&&r==null)continue
            val w=r?.weight?:f[at+6];if(w<=0)continue
            val contact=local(r?.hold?.point?:f.copyOfRange(at,at+3))
            val n=mth.unit(dir(r?.hold?.normal?:f.copyOfRange(at+3,at+6)))
            val lip=r?.hold?.lip?:if(n[1]>.9)1.0 else 0.0
            val projected=mth.unit(mth.add(up,n,-mth.dot(up,n)))
            val uphill=mth.scale(outward,-1.0)
            val fingers=if(raw!=null&&i>=2)projected else if(raw==null){if(n[1]>.9)uphill else projected}
                else if(mth.norm(projected)<1e-9)uphill else mth.unit(mth.add(mth.scale(projected,1-lip),uphill,lip))
            val hand=i<2;val sign=if(i%2==0)-1.0 else 1.0
            val orientation:DoubleArray
            val goal:DoubleArray
            val pole:DoubleArray
            if(hand){
                val x=mth.scale(n,-sign);val y=mth.scale(mth.unit(mth.add(fingers,x,-mth.dot(fingers,x))),-1.0)
                orientation=mth.mul(mth.basis(x,y,mth.cross(x,y)),values(handFrames,i*7+3,4))
                val palm=mth.add(contact,n,if(raw!=null).018+.011*lip else .018)
                if(raw!=null){
                    val offset=mth.add(palm,uphill,.014*lip)
                    offset.copyInto(palm)
                    if(raw.kind==1&&raw.t>.59)mth.add(palm,up,mth.ease(.60,.82,raw.t)*.12).copyInto(palm)
                }
                goal=mth.add(palm,mth.rotate(orientation,values(handFrames,i*7,3)),-1.0)
                pole=mth.add(mth.add(mth.scale(across,sign*.65),outward,.27),up,-.71)
            }else{
                orientation=mth.basis(mth.unit(mth.cross(n,fingers)),n,fingers)
                goal=mth.add(mth.add(contact,n,if(raw==null&&n[1]>.9)soles[i-2].toDouble().coerceIn(.035,.16) else .115),fingers,-.026)
                pole=mth.add(mth.scale(outward,-1.0),up,.46)
            }
            val a=chains[i*3];val b=chains[i*3+1];val c=chains[i*3+2]
            val root=joint(body,a);val middle=joint(body,b);val end=joint(body,c)
            val bend=if(raw!=null&&!hand)mth.cross(doubleArrayOf(-1.0,0.0,0.0),mth.add(goal,root,-1.0)) else pole
            if(raw!=null&&hand){
                val target=handTarget(raw,i,r!!)
                val wrist=local(target.wrist);val handQ=mth.mul(inverseYaw,target.orientation)
                solveArm(body,i,wrist,handQ,pole,w,dt)
                contactCount++;contactError=max(contactError,mth.norm(mth.add(joint(body,c),wrist,-1.0)));continue
            }
            if(raw!=null&&!hand){
                val target=mth.add(end,mth.add(goal,end,-1.0),w)
                val rotation=NativeContactFit.slerp(jointRotation(body,c),orientation,w)
                if(solveLeg(body,i-2,target,bend,rotation,w,true,dt)){
                    contactCount++;contactError=max(contactError,mth.norm(mth.add(joint(body,c),target,-1.0)));continue
                }
            }
            val solved=Native.limb(root+middle+end+goal+bend+doubleArrayOf(w))?:continue
            correct(a,root,solved.copyOfRange(0,4))
            correct(b,joint(body,b),solved.copyOfRange(4,8))
            val endRotation=mth.mul(orientation,mth.conj(jointRotation(body,c)))
            correct(c,joint(body,c),mth.mixIdentity(endRotation,w))
            contactCount++;contactError=max(contactError,solved[8])
        }
        // Source mantle/crest places each sole on the actual destination
        // surface, after releasing the previous contact. Presentation only.
        if(raw!=null){
            val sole=soles.minOrNull()!!.toDouble()
            for(i in 0..1){
                val a=chains[(i+2)*3];val b=chains[(i+2)*3+1];val c=chains[(i+2)*3+2]
                val hip=joint(body,a);val knee=joint(body,b);val ankle=joint(body,c)
                val worldHip=mth.rotate(mth.conj(inverseYaw),hip)
                val plant=raw.plant(i,sole,worldHip[1]+origin[1],tread,Native::presentationFloor)?:continue
                val target=local(plant.ankle)
                val goal=mth.add(ankle,mth.add(target,ankle,-1.0),plant.blend)
                mth.add(goal,up,plant.arc).copyInto(goal)
                val axis=if(plant.guarded)across else doubleArrayOf(-1.0,0.0,0.0)
                val pole=mth.cross(axis,mth.add(goal,hip,-1.0))
                val desired=doubleArrayOf(-sin(lean/2),0.0,0.0,cos(lean/2))
                val rotation=NativeContactFit.slerp(jointRotation(body,c),desired,plant.blend)
                if(solveLeg(body,i,goal,pole,rotation,plant.weight,!plant.guarded,dt,plant.minFlex))continue
                val solved=Native.limb(hip+knee+ankle+goal+pole+doubleArrayOf(plant.weight))?:continue
                correct(a,hip,solved.copyOfRange(0,4))
                correct(b,joint(body,b),solved.copyOfRange(4,8))
                correct(c,joint(body,c),mth.mixIdentity(mth.mul(doubleArrayOf(-sin(lean/2),0.0,0.0,cos(lean/2)),mth.conj(jointRotation(body,c))),plant.blend))
            }
        }

    }
    fun dispose(){
        for(m in meshes){GL.glDeleteVertexArrays(1,intArrayOf(m.vao),0);GL.glDeleteBuffers(2,intArrayOf(m.vbo,m.ebo),0)}
        GL.glDeleteProgram(program)
    }
    fun draw(mvp:FloatArray,p:DoubleArray,dt:Double,contacts:DoubleArray?,action:Double=-1.0,face:Double?=null,rawAction:DoubleArray?=null,prior:DoubleArray?=null,alpha:Double=1.0,player:Boolean=false){
        val poseStart=if(player)System.nanoTime() else 0L
        val speed=hypot(p[5],p[7]);val next=when{action>=0&&clipCount==9->8;p[12]==2.0->6;p[12]==1.0->7;p[10]>0->3;p[11]>0->5;p[8]==0.0->4;speed<.15->0;speed>4.5->2;else->1}
        if(previousTick<0||p[3]<previousTick)resetPresentation()
        previousTick=p[3]
        if(next!=active){active=next;transition=0.0}
        transition=min(1.0,transition+dt*8)
        phase=(phase+dt/durations[active]*(if(active==1)(speed/2.6).coerceIn(.1,1.8) else 1.0))%1.0
        val previousHeading=heading
        if(rawAction==null){
            if(speed>.12)headingTarget=atan2(p[5],p[7])
            // Continue the existing movement heading's convergence after
            // releasing input; this is presentation, not automatic camera yaw.
            if(speed>.12||player&&p[8]!=0.0&&p[10]==0.0&&p[11]==0.0&&action<0&&face==null)
                headingTarget?.let{target->heading+=NativeContactFit.wrap(target-heading)*(1-exp(-12*dt))}
            if(face!=null){heading=face;headingTarget=null}
        }else{headingTarget=null;turn.reset();turnFeet.fill(null)}
        val traversal=contacts?.takeIf{it[0]>0}
        val raw=NativeTraversalPose.decode(rawAction)?.atRender(alpha)
        rawPose=raw!=null
        if(raw!=null){
            val yaw=atan2(-raw.outward[0],-raw.outward[2])
            if(raw.key!=traversalKey){turnFrom=if(traversalKey==null)yaw else heading;if(traversalKey==null)resetContactFit();legLeanFrom=legLean;legDropFrom=legDrop}
            heading=yaw+atan2(sin(turnFrom-yaw),cos(turnFrom-yaw))*(1-TraversalMath.ease(0.0,.44,raw.t))
            traversalKey=raw.key
        }else{traversalKey=null;if(traversal!=null)heading=atan2(-traversal[2],-traversal[3])}
        val tread=if(raw?.kind==1)raw.tread(Native.presentationFloor(raw.from[0],raw.from[2],raw.from[1]+.48)) else null
        val root=if(player)visual.root(p,prior,alpha,dt,raw,Native::presentationFloor) else p.copyOfRange(0,3)
        renderRootY=root[1]
        val ground=player&&traversal==null&&p[8]!=0.0&&p[10]==0.0
        val support=if(ground)NativeVisualRoot.sample(root,p[1],p[5],p[7],Native::presentationFloor) else NativeVisualRoot.Support(root[1],false)
        val origin=root.copyOf()
        visualLean=raw?.lean()?:0.0
        if(traversal!=null){
            visual.resetBody()
            if(traversal[0]==1.0&&raw?.kind!=4)origin[1]=TraversalMath.visualY(traversal[32],traversal[33],raw?.t?:traversal[1],raw?.let{tread?.low==true})
        }else if(player)visual.speed(speed,dt)
        val turnRate=if(dt>0)NativeContactFit.wrap(heading-previousHeading)/max(dt,.001) else 0.0
        turn.update(dt,turnRate,visual.gaitSpeed,ground&&action<0&&face==null&&p[11]==0.0)
        pivotWeight=turn.weight
        if(turn.weight>0){pivotFrames++;gaitFeet.fill(null);treadFeet.fill(Double.NaN)}else turnFeet.fill(null)
        GL.glUseProgram(program);GL.glUniformMatrix4fv(uniforms[0],1,false,mvp,0)
        val sample=if(active==8)action.coerceIn(0.0,1.0)*(samples-1) else if(traversal!=null)(raw?.t?:traversal[1]).coerceIn(0.0,1.0)*(samples-1) else phase*samples;val a=sample.toInt()%samples;val c=if(traversal!=null||active==8)min(samples-1,a+1) else (a+1)%samples;val u=(sample-a).toFloat()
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
            m.r.copyInto(m.pr);m.d.copyInto(m.pd)
        }
        contactCount=0;contactError=0.0
        if(raw!=null){
            val body=meshes.first{it.mode==0};authoredBase(raw,tread);fitReach(body,raw,origin,heading,visualLean,dt)
            visualLean=fitLegSupport(body,raw,origin,heading,visualLean,dt)
        }
        actorRotation=TraversalMath.mul(NativeContactFit.axisAngle(doubleArrayOf(0.0,1.0,0.0),heading),NativeContactFit.axisAngle(doubleArrayOf(1.0,0.0,0.0),visualLean))
        if(traversal!=null){gaitFeet.fill(null);treadFeet.fill(Double.NaN);applyContacts(traversal,origin,heading,raw,tread,visualLean,dt)}
        else if(player){
            val mth=TraversalMath;val body=meshes.first{it.mode==0}
            val yaw=doubleArrayOf(0.0,sin(heading/2),0.0,cos(heading/2))
            val sole=soles.minOrNull()!!.toDouble()
            val gait=if(p[11]==0.0&&turn.weight<.005)((visual.gaitSpeed-.15)/.5).coerceIn(0.0,1.0) else 0.0
            if(turn.weight>0){
                // Blend the source pivot channels into the existing sampled
                // gait. The source controller enables this only on slow turns.
                for(i in 0..1){
                    val p=(turn.phase+i*PI)%(2*PI);val lift=if(p<PI)sin(p) else 0.0
                    val ids=intArrayOf(chains[(i+2)*3],chains[(i+2)*3+1],chains[(i+2)*3+2])
                    val values=arrayOf(doubleArrayOf(8+22*lift,4+5*lift),doubleArrayOf(7+32*lift),doubleArrayOf(4*lift))
                    for(j in ids.indices){val id=ids[j];val angles=DoubleArray(values[j].size){k->values[j][k].coerceIn(limits[id][k][0],limits[id][k][1])}
                        val desired=NativeRigPose.rotation(poseAxes[id],angles)
                        setLocal(body,id,NativeContactFit.slerp(localRotation(body,id),desired,turn.weight))
                    }
                }
            }
            val errors=mutableListOf<Double>()
            if(ground&&action<0)for(i in 0..1){
                val foot=mth.rotate(yaw,joint(body,chains[(i+2)*3+2]))
                val h=Native.presentationFloor(root[0]+foot[0],root[2]+foot[2],p[1]+.48)
                val w=1-gait+gait*NativeVisualRoot.stance(phase*2*PI,i)
                if(h.isFinite()&&abs(h-p[1])<=.5&&w>0)errors.add((h+sole-support.y-foot[1])*w)
            }
            origin[1]=visual.body(root[1],support.y,NativeVisualRoot.correction(errors,support.stepped),dt,ground,speed)
            if(ground&&action<0&&p[11]==0.0)for(i in 0..1){
                val a=chains[(i+2)*3];val b=chains[(i+2)*3+1];val c=chains[(i+2)*3+2]
                val hip=joint(body,a);val knee=joint(body,b);val ankle=joint(body,c)
                val f=mth.add(origin,mth.rotate(yaw,ankle))
                val floor:(Double,Double,Double)->Double={x,z,y->Native.presentationFloor(x,z,y+.48)}
                if(turn.weight>=.005){
                    val neutral=mth.add(origin,mth.rotate(yaw,restPivots[c]))
                    val step=turn.foot(turnFeet[i],i,f,neutral);turnFeet[i]=step.state
                    val surface=floor(step.x,step.z,p[1])
                    if(surface.isFinite()&&abs(surface-p[1])<=.5){
                        val goal=mth.rotate(mth.conj(yaw),mth.add(doubleArrayOf(step.x,f[1]+(surface+sole-f[1])*turn.weight+step.lift,step.z),origin,-1.0))
                        val dir=mth.unit(mth.add(goal,hip,-1.0))
                        val pole=mth.cross(doubleArrayOf(-1.0,0.0,0.0),dir)
                        if(solveLeg(body,i,goal,pole,jointRotation(body,c),1.0,false,dt))continue
                    }
                    turnFeet[i]=null
                }
                val useGait=visual.gaitSpeed>.15&&turn.weight<.005
                val contact=if(useGait)NativeFootSupport.gait(gaitFeet[i],i,phase*2*PI,visual.gaitSpeed,f,sole,p[1],dt,floor) else null
                gaitFeet[i]=contact?.state
                val x=contact?.x?:f[0];val z=contact?.z?:f[2];val h=floor(x,z,p[1])
                if(!h.isFinite()||abs(h-p[1])>.5){treadFeet[i]=Double.NaN;continue}
                var delta=NativeVisualRoot.footCorrection(h+sole-f[1],1-gait+gait*NativeVisualRoot.stance(phase*2*PI,i))
                val lock=contact?.weight?:0.0
                if(useGait){val ahead=NativeFootSupport.anticipate(x,z,h,p[1],p[5],p[7],lock,floor);if(ahead>h)delta=max(delta,min(.27,ahead+sole-f[1]))}
                val rotation=jointRotation(body,c)
                val worldQ=mth.mul(yaw,rotation)
                val offsets=Array(soleOffsets[i].size){mth.rotate(worldQ,soleOffsets[i][it])}
                val tread=NativeFootSupport.tread(x,z,h,p[1],p[5],p[7],offsets,lock,p[1]-h>.06||treadFeet[i].isFinite(),floor)
                val target=NativeFootSupport.continueTread(treadFeet[i],tread,f[1]+delta,dt)
                if(target!=null){delta=max(delta,min(.48,target-f[1]));treadFeet[i]=f[1]+delta}else treadFeet[i]=Double.NaN
                val weight=NativeFootSupport.weight(delta,hypot(x-f[0],z-f[2]))
                if(weight<=0)continue
                val goal=mth.rotate(mth.conj(yaw),mth.add(doubleArrayOf(x,f[1]+delta,z),origin,-1.0))
                val dir=mth.unit(mth.add(goal,hip,-1.0))
                var pole=mth.add(knee,hip,-1.0);pole=mth.add(pole,dir,-mth.dot(pole,dir))
                var forward=mth.add(doubleArrayOf(0.0,0.0,1.0),dir,-dir[2])
                if(mth.dot(forward,forward)>1e-7){
                    forward=mth.unit(forward);val mix=(mth.dot(pole,forward)/.045).coerceIn(0.0,1.0)
                    pole=if(mix>0)mth.unit(pole) else forward
                    pole=mth.add(mth.scale(pole,mix),forward,1-mix)
                }
                if(solveLeg(body,i,goal,pole,rotation,weight,false,dt))continue
                val solved=Native.limb(hip+knee+ankle+goal+pole+doubleArrayOf(weight))?:continue
                correct(a,hip,solved.copyOfRange(0,4));correct(b,joint(body,b),solved.copyOfRange(4,8))
                correct(c,joint(body,c),mth.mul(rotation,mth.conj(jointRotation(body,c))))
            }else{gaitFeet.fill(null);treadFeet.fill(Double.NaN)}
        }
        val mth=TraversalMath
        val body=meshes.first{it.mode==0}
        var rotation=mth.mul(NativeContactFit.axisAngle(doubleArrayOf(0.0,1.0,0.0),heading),NativeContactFit.axisAngle(doubleArrayOf(1.0,0.0,0.0),visualLean))
        if(player){
            rotation=blendBoundary(body,raw,root,origin,rotation,dt)
            if(raw!=null)for(i in 0..1){limitHinge(body,chains[(i+2)*3+1],i,dt,false);limitHinge(body,chains[(i+2)*3+2],i,dt,true)}
            if(raw!=null&&tread!=null){
                val inverse=mth.conj(rotation)
                for(i in 0..1)repeat(2){
                    val a=chains[(i+2)*3];val b=chains[(i+2)*3+1];val c=chains[(i+2)*3+2]
                    val ankle=joint(body,c);val hip=joint(body,a);val footQ=jointRotation(body,c)
                    val worldAnkle=mth.add(origin,mth.rotate(rotation,ankle))
                    val worldHip=mth.add(origin,mth.rotate(rotation,hip))
                    var lift=0.0;var away=0.0
                    val edge=raw.contact(0)?.hold?.takeIf{h->h.lip>.999&&h.normal[1]>.999&&raw.contact(1)?.hold?.normal?.get(1)?.let{it>.999}==true}?.point
                    for(sample in soleOffsets[i]){
                        val point=mth.add(worldAnkle,mth.rotate(mth.mul(rotation,footQ),sample))
                        lift=max(lift,tread.floor+.006-point[1])
                        if(edge!=null){val depth=mth.dot(mth.add(edge,point,-1.0),raw.outward);away=max(away,depth*mth.ease(0.0,.09,edge[1]-point[1]))}
                    }
                    val tooHigh=tread.guarded&&worldAnkle[1]>worldHip[1]-.14
                    if(max(lift,away)<.002&&!tooHigh)return@repeat
                    val target=mth.add(worldAnkle,raw.outward,away);target[1]+=lift
                    if(tread.guarded)target[1]=min(target[1],worldHip[1]-.14)
                    val goal=mth.rotate(inverse,mth.add(target,origin,-1.0))
                    val pole=mth.cross(mth.rotate(inverse,raw.across),mth.add(goal,hip,-1.0))
                    val flex=if(tread.guarded)max(0.0,NativeContactFit.signed(localRotation(body,b),mth.unit(poseAxes[b][0]))*180/PI) else 0.0
                    if(solveLeg(body,i,goal,pole,footQ,1.0,false,0.0,flex))limitHinge(body,c,i,0.0,false)
                }
            }
            if(raw!=null){
                posedFrames++
                for(i in 0..1)for(id in intArrayOf(chains[(i+2)*3+1],chains[(i+2)*3+2])){
                    val axis=mth.unit(poseAxes[id][0]);val q=mth.unit(localRotation(body,id))
                    val angle=NativeContactFit.wrap(NativeContactFit.signed(q,axis))
                    val projected=NativeContactFit.axisAngle(axis,angle)
                    val e=2*acos(abs(mth.dot(q,projected)).coerceIn(0.0,1.0))
                    val range=limits[id][0];val beyond=max(0.0,max(range[0]*PI/180-angle,angle-range[1]*PI/180))
                    maxHingeError=max(maxHingeError,e);maxHingeLimit=max(maxHingeLimit,beyond)
                }
            }
            if(raw!=null)for(i in 0..1){
                val c=raw.contact(i)?:continue
                if(c.weight>=.99){
                    val wrist=mth.add(origin,mth.rotate(rotation,joint(body,chains[i*3+2])))
                    finalWristGap=max(finalWristGap,mth.norm(mth.add(wrist,handTarget(raw,i,c).wrist,-1.0)));plantedSamples++
                }
            }
            // The selected canonical sole points are actual authored footprint
            // anchors. This is not a full GPU-skinned mesh intersection test.
            if(profilePose&&(ground||tread!=null))for(i in 0..1){
                val id=chains[(i+2)*3+2];val ankle=mth.add(origin,mth.rotate(rotation,joint(body,id)))
                val footQ=mth.mul(rotation,jointRotation(body,id))
                for(sample in soleOffsets[i]){
                    val point=mth.add(ankle,mth.rotate(footQ,sample))
                    val h=Native.presentationFloor(point[0],point[2],p[1]+.48)
                    if(h.isFinite()&&abs(h-p[1])<=.5){soleSamples++;finalSoleDepth=max(finalSoleDepth,max(0.0,h-point[1]))}
                }
            }
            lastLocals=Array(47){localRotation(body,it)};lastVisualRotation=rotation;lastPelvis=pelvisLocal(body)
        }
        visualPosition=origin.copyOf()
        Matrix.setIdentityM(world,0);Matrix.translateM(world,0,origin[0].toFloat(),origin[1].toFloat(),origin[2].toFloat())
        val angle=2*acos(rotation[3].coerceIn(-1.0,1.0))
        val axis=mth.unit(rotation.copyOfRange(0,3))
        if(mth.norm(axis)>1e-9)Matrix.rotateM(world,0,(angle*180/PI).toFloat(),axis[0].toFloat(),axis[1].toFloat(),axis[2].toFloat())
        if(player){
            val body=meshes.first{it.mode==0};val id=chains[5]
            val at=joint(body,id);val q=mth.unit(jointRotation(body,id))
            val hand=FloatArray(16);Matrix.setIdentityM(hand,0);Matrix.translateM(hand,0,at[0].toFloat(),at[1].toFloat(),at[2].toFloat())
            val a=2*acos(q[3].coerceIn(-1.0,1.0));val axis=mth.unit(q.copyOfRange(0,3))
            if(mth.norm(axis)>1e-9)Matrix.rotateM(hand,0,(a*180/PI).toFloat(),axis[0].toFloat(),axis[1].toFloat(),axis[2].toFloat())
            val result=rightHandMatrix?:FloatArray(16);Matrix.multiplyMM(result,0,world,0,hand,0);rightHandMatrix=result
        }
        val mode=if(raw!=null)2 else if(turn.weight>0)1 else 0
        val poseEnd=if(player)System.nanoTime() else 0L
        val synchronize=player&&profilePose&&timing.sample(mode)
        if(synchronize)GL.glFinish()
        val drawStart=if(player)System.nanoTime() else 0L
        for(m in meshes){
            if(m.mode==0)poseSignal=m.pr[4]
            Matrix.multiplyMM(model,0,world,0,m.base,0)
            GL.glUniformMatrix4fv(uniforms[1],1,false,model,0)
            GL.glUniform1i(uniforms[2],m.mode)
            GL.glUniform1f(uniforms[3],m.blend)
            GL.glUniform4fv(uniforms[4],m.palette,m.pr,0)
            GL.glUniform4fv(uniforms[5],m.palette,m.pd,0)
            GL.glBindVertexArray(m.vao);GL.glDrawElements(GL.GL_TRIANGLES,m.count,GL.GL_UNSIGNED_INT,0)
        }
        if(player){
            val submitted=System.nanoTime()
            val sync=if(synchronize){GL.glFinish();System.nanoTime()-drawStart}else null
            timing.record(mode,poseEnd-poseStart,submitted-drawStart,sync)
        }
    }
}
