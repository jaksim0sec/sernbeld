package dev.sernbeld.authority;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// No third-party test runner. Exercises the actual Activity and input path.
public final class PreviewSmoke extends Instrumentation {
    private static final Pattern POS = Pattern.compile("pos (-?\\d+\\.\\d+) (-?\\d+\\.\\d+) (-?\\d+\\.\\d+) \\| tick (\\d+)");
    private Activity activity;
    private static final class State {
        final double x,y,z; final long tick; final String message;
        State(String value,Matcher m) {
            x=Double.parseDouble(m.group(1));y=Double.parseDouble(m.group(2));
            z=Double.parseDouble(m.group(3));tick=Long.parseLong(m.group(4));message=value;
        }
    }
    @Override public void onCreate(Bundle args) { super.onCreate(args);start(); }
    private static TextView find(View view,Predicate<String> matches) {
        if(view instanceof TextView && matches.test(((TextView)view).getText().toString()))return (TextView)view;
        if(view instanceof ViewGroup) {
            ViewGroup group=(ViewGroup)view;
            for(int i=0;i<group.getChildCount();i++) {
                TextView found=find(group.getChildAt(i),matches);if(found!=null)return found;
            }
        }
        return null;
    }
    private TextView view(Predicate<String> matches) {
        AtomicReference<TextView> ref=new AtomicReference<>();
        runOnMainSync(()->ref.set(find(activity.getWindow().getDecorView(),matches)));
        return ref.get();
    }
    private State state() {
        AtomicReference<String> text=new AtomicReference<>("");
        runOnMainSync(()->{
            TextView v=find(activity.getWindow().getDecorView(),s->s.startsWith("Original V10 geometry")||s.startsWith("Original motion-lab subset")||s.startsWith("Original starter terrain")||s.startsWith("Original town corridor")||s.startsWith("Original skeletal encounter")||s.startsWith("Original skeletal group")||s.startsWith("Original equipped wand group")||s.startsWith("Source sampled pose encounter")||s.startsWith("Source full-body pose encounter")||s.startsWith("Source equipped live pose encounter")||s.startsWith("Source live pose encounter")||s.startsWith("Authority ")||s.startsWith("Loading original"));
            if(v!=null)text.set(v.getText().toString());
        });
        String s=text.get();
        if(s.contains("failed"))throw new AssertionError(s);
        Matcher m=POS.matcher(s);
        return m.find()?new State(s,m):null;
    }
    private State await(Predicate<State> test,String why) {
        long until=SystemClock.uptimeMillis()+30000;
        State last=null;
        while(SystemClock.uptimeMillis()<until) {
            last=state();if(last!=null&&test.test(last))return last;
            SystemClock.sleep(100);
        }
        throw new AssertionError(why+"; last="+(last==null?"no status":last.message));
    }
    private void click(String label) {
        TextView v=view(s->s.equals(label));if(v==null)throw new AssertionError("Missing "+label);
        runOnMainSync(v::performClick);
    }
    // Resolve both real buttons before issuing the two ordered GL commands.
    // Avoid a second UI lookup/main-thread round trip consuming an entire
    // short cast before the mid-cast snapshot is requested.
    private void clickTogether(String first,String second) {
        TextView a=view(s->s.equals(first)),b=view(s->s.equals(second));
        if(a==null||b==null)throw new AssertionError("Missing "+first+" or "+second);
        runOnMainSync(()->{a.performClick();b.performClick();});
    }
    private void waitForWindow(){
        long until=SystemClock.uptimeMillis()+10000;while(SystemClock.uptimeMillis()<until){
            java.util.concurrent.atomic.AtomicBoolean ready=new java.util.concurrent.atomic.AtomicBoolean();runOnMainSync(()->ready.set(activity.hasWindowFocus()&&activity.getWindow().getDecorView().isShown()));
            if(ready.get())return;SystemClock.sleep(100);
        }throw new AssertionError("Activity window did not gain input focus");
    }
    private void holdPad(float px,float py,long duration) {
        waitForWindow();
        TextView pad=view(s->s.equals("MOVE"));if(pad==null)throw new AssertionError("Missing MOVE");
        int[] loc=new int[2];float[] point=new float[2];
        runOnMainSync(()->{pad.getLocationOnScreen(loc);point[0]=loc[0]+px*pad.getWidth();point[1]=loc[1]+py*pad.getHeight();});
        long down=SystemClock.uptimeMillis();
        MotionEvent event=MotionEvent.obtain(down,down,MotionEvent.ACTION_DOWN,point[0],point[1],0);
        sendPointerSync(event);event.recycle();
        SystemClock.sleep(duration);
        event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,point[0],point[1],0);
        sendPointerSync(event);event.recycle();
    }
    private State holdPadUntil(float px,float py,Predicate<State> test,String why) {
        waitForWindow();
        TextView pad=view(s->s.equals("MOVE"));if(pad==null)throw new AssertionError("Missing MOVE");
        int[] loc=new int[2];float[] point=new float[2];
        runOnMainSync(()->{pad.getLocationOnScreen(loc);point[0]=loc[0]+px*pad.getWidth();point[1]=loc[1]+py*pad.getHeight();});
        long down=SystemClock.uptimeMillis();
        MotionEvent event=MotionEvent.obtain(down,down,MotionEvent.ACTION_DOWN,point[0],point[1],0);
        sendPointerSync(event);event.recycle();
        try{return await(test,why);}
        finally{MotionEvent up=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,point[0],point[1],0);sendPointerSync(up);up.recycle();}
    }
    private android.opengl.GLSurfaceView findGL(View v){
        if(v instanceof android.opengl.GLSurfaceView)return (android.opengl.GLSurfaceView)v;
        if(v instanceof ViewGroup){ViewGroup g=(ViewGroup)v;for(int i=0;i<g.getChildCount();i++){android.opengl.GLSurfaceView r=findGL(g.getChildAt(i));if(r!=null)return r;}}
        return null;
    }
    private double dragView(boolean look,boolean reverse,boolean hold){
        waitForWindow();
        float[] p=new float[4];runOnMainSync(()->{
            View v=findGL(activity.getWindow().getDecorView());if(v==null)throw new AssertionError("Missing GL input surface");
            int[] xy=new int[2];v.getLocationOnScreen(xy);
            p[0]=xy[0]+v.getWidth()*(look?.55f:.30f);p[1]=xy[1]+v.getHeight()*.48f;
            p[2]=p[0]+(look?Math.min(262f,v.getWidth()*.30f):44f*activity.getResources().getDisplayMetrics().density);p[3]=p[1];
        });
        if(reverse){float temp=p[0];p[0]=p[2];p[2]=temp;}
        long down=SystemClock.uptimeMillis();MotionEvent event=MotionEvent.obtain(down,down,MotionEvent.ACTION_DOWN,p[0],p[1],0);sendPointerSync(event);event.recycle();
        event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_MOVE,p[2],p[3],0);sendPointerSync(event);event.recycle();
        if(hold)SystemClock.sleep(750);
        event=MotionEvent.obtain(down,SystemClock.uptimeMillis(),MotionEvent.ACTION_UP,p[2],p[3],0);sendPointerSync(event);event.recycle();
        return -.006*(p[2]-p[0]);
    }
    private void closeActivity(){
        final Activity old=activity;
        final String mode=old.getIntent().getStringExtra("sceneMode");
        java.util.concurrent.atomic.AtomicBoolean destroyed=new java.util.concurrent.atomic.AtomicBoolean(false);
        runOnMainSync(old::finish);waitForIdleSync();
        long deadline=SystemClock.uptimeMillis()+15000;
        do{
            runOnMainSync(()->destroyed.set(old.isDestroyed()));
            if(destroyed.get())return;
            SystemClock.sleep(100);
        }while(SystemClock.uptimeMillis()<deadline);
        throw new AssertionError("Old Activity not destroyed, sceneMode="+mode);
    }
    private byte[] readAsset(String path)throws Exception{
        try(java.io.InputStream in=getTargetContext().getAssets().open(path);java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream()){
            byte[] b=new byte[16384];int n;while((n=in.read(b))>=0)out.write(b,0,n);return out.toByteArray();
        }
    }
    private String prepareLiveAdmissionSave()throws Exception{
        Native n=Native.INSTANCE;
        try{
            if(!n.init(readAsset("encounter-pose-live/scene.txt"),readAsset("encounter-pose-live/world.glb"),91,0,new int[0]))throw new AssertionError(n.error());
            for(int i=0;i<1200&&n.encounter()[9]<0;i++){
                double[] p=n.state(),e=n.encounter();double dx=e[5]-p[0],dz=p[2]-e[7],len=Math.hypot(dx,dz);
                int x=len>1.1?(int)Math.round(dx/len*1000):0,z=len>1.1?(int)Math.round(dz/len*1000):0;
                if(n.step(x,z,false,false)==null)throw new AssertionError(n.error());
            }
            if(n.encounter()[9]<0||n.encounterLivePose()==null)throw new AssertionError("Live admission not reached");
            String save=n.save();if(save==null)throw new AssertionError("Live admission save missing");return save;
        }finally{n.close();}
    }
    private String prepareEquippedReadySave()throws Exception{
        Native n=Native.INSTANCE;
        try{
            String mode="encounter-pose-live-equipped";
            if(!n.init(readAsset(mode+"/scene.txt"),readAsset(mode+"/world.glb"),91,0,new int[0]))throw new AssertionError(n.error());
            for(int i=0;i<1200&&n.encounter()[11]==0;i++){
                double[] p=n.state(),e=n.encounter();double dx=e[5]-p[0],dz=p[2]-e[7],len=Math.hypot(dx,dz);
                int x=len>1.2?(int)Math.round(dx/len*1000):0,z=len>1.2?(int)Math.round(dz/len*1000):0;
                if(n.step(x,z,false,false)==null)throw new AssertionError(n.error());
            }
            org.json.JSONArray rows=new org.json.JSONArray(n.playerEquipment());
            if(rows.length()!=1||rows.getJSONArray(0).getLong(1)<=0||!rows.getJSONArray(0).getString(2).equals("training_sword")||rows.getJSONArray(0).getBoolean(3)||n.encounter()[11]==0)throw new AssertionError("Missing owned equipped ready state");
            String save=n.save();if(save==null)throw new AssertionError("Missing equipped save");return save;
        }finally{n.close();}
    }
    private void writePoseSave(android.util.AtomicFile file,byte[] bytes)throws Exception{
        java.io.FileOutputStream stream=file.startWrite();try{stream.write(bytes);file.finishWrite(stream);}catch(Exception e){file.failWrite(stream);throw e;}
    }
    private String nearTownSave,farTownSave,gatherTownSave;
    private void writeTownSave(String save)throws Exception{
        android.util.AtomicFile file=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-town-v9.save"));
        java.io.FileOutputStream stream=file.startWrite();try{stream.write(save.getBytes(java.nio.charset.StandardCharsets.UTF_8));file.finishWrite(stream);}catch(Exception e){file.failWrite(stream);throw e;}
    }
    private int prepareTownResidentSave()throws Exception{
        // Instrumentation-only fixture through the exact production parser.
        // The Activity subsequently consumes it through its ordinary Load UI.
        byte[] glb=readAsset("town/world.glb");
        String scene=new String(readAsset("town/scene.txt"),java.nio.charset.StandardCharsets.UTF_8);
        org.json.JSONObject meta=new org.json.JSONObject(new String(readAsset("town/scene.json"),java.nio.charset.StandardCharsets.UTF_8));
        org.json.JSONArray rows=meta.getJSONArray("targets"),nodes=new org.json.JSONObject(new String(readAsset("town/interior.json"),java.nio.charset.StandardCharsets.UTF_8)).getJSONArray("nodeIndices");
        int[] details=new int[nodes.length()];for(int i=0;i<details.length;i++)details[i]=nodes.getInt(i);
        int smith=0;for(int i=0;i<rows.length();i++){org.json.JSONObject t=rows.getJSONObject(i);if(t.getString("identity").equals("starter-smith-01"))smith=t.getInt("id");}
        if(smith==0)throw new AssertionError("Missing source smith");
        Native n=Native.INSTANCE;double x=0,z=0;boolean found=false;double[] targets=null;
        try{
            if(!n.init(scene.getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details))throw new AssertionError(n.error());
            double[] snapshot=n.targets();targets=snapshot;for(int i=1;i<snapshot.length;i+=9)if((int)snapshot[i]==smith&&snapshot[i+8]>0){x=snapshot[i+2];z=snapshot[i+4];found=true;}
        }finally{n.close();}
        if(!found)throw new AssertionError("Source smith not visible at start");
        String save=null;int at=4+meta.getJSONArray("water").length();
        for(double[] offset:new double[][]{{0,0},{.8,0},{-.8,0},{0,.8},{0,-.8}}){
            String[] lines=scene.split("\\n",-1);lines[at]=Math.round((x+offset[0])*1000)+" "+Math.round((z+offset[1])*1000)+" 0 1";
            try{
                if(!n.init(String.join("\n",lines).getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details))throw new AssertionError(n.error());
                n.step(300,0,false,false);for(int i=0;i<60;i++)n.step(0,0,false,false);
                if(n.nearby()==smith){save=n.save();break;}
            }finally{n.close();}
        }
        if(save==null)throw new AssertionError("Missing source smith interaction fixture");
        try{
            if(!n.init(scene.getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details)||!n.restore(save)||n.nearby()!=smith)
                throw new AssertionError("Relocated fixture cannot restore against original scene");
        }finally{n.close();}
        nearTownSave=save;
        // Farthest actual visible authored target; no runtime teleport or
        // altered authority contract. Save is restored in the original scene.
        double farX=0,farZ=0,dist=0;
        for(int i=1;i<targets.length;i+=9)if(targets[i+8]>0){double d=Math.hypot(targets[i+2]-x,targets[i+4]-z);if(d>dist){dist=d;farX=targets[i+2];farZ=targets[i+4];}}
        if(dist<180)throw new AssertionError("No authored far source target");
        String[] lines=scene.split("\\n",-1);lines[at]=Math.round(farX*1000)+" "+Math.round(farZ*1000)+" 0 1";
        try{
            if(!n.init(String.join("\n",lines).getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details))throw new AssertionError(n.error());
            n.step(300,0,false,false);for(int i=0;i<60;i++)n.step(0,0,false,false);farTownSave=n.save();
        }finally{n.close();}
        try{
            if(!n.init(scene.getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details)||!n.restore(farTownSave))
                throw new AssertionError("Far fixture cannot restore against original scene");
        }finally{n.close();}
        org.json.JSONArray gatherPos=meta.getJSONObject("economy").getJSONArray("nodes").getJSONObject(0).getJSONArray("position");
        for(double[] offset:new double[][]{{0,0},{.65,0},{-.65,0},{0,.65},{0,-.65},{1.25,0},{-1.25,0},{0,1.25},{0,-1.25}}){
            String[] probe=scene.split("\\n",-1);probe[at]=Math.round(gatherPos.getDouble(0)+offset[0]*1000)+" "+Math.round(gatherPos.getDouble(2)+offset[1]*1000)+" 0 1";
            try{
                if(!n.init(String.join("\n",probe).getBytes(java.nio.charset.StandardCharsets.UTF_8),glb,91,0,details))throw new AssertionError(n.error());
                n.step(300,0,false,false);for(int i=0;i<60;i++)n.step(0,0,false,false);
                if(new org.json.JSONObject(n.economy()).getInt("gather")==20001){gatherTownSave=n.save();break;}
            }finally{n.close();}
        }
        if(gatherTownSave==null)throw new AssertionError("Missing source gather fixture");
        writeTownSave(nearTownSave);return smith;
    }
    private int metric(State s,String key){Matcher m=Pattern.compile(key+" (\\d+)").matcher(s.message);return m.find()?Integer.parseInt(m.group(1)):0;}
    private boolean chunksSettled(State s){Matcher m=Pattern.compile("chunks (\\d+)/\\d+ wanted (\\d+)").matcher(s.message);return m.find()&&Integer.parseInt(m.group(1))>0&&m.group(1).equals(m.group(2));}
    // Independent numerical checkpoints from the accepted source-pose schedule.
    private static void near(double actual,double expected,String label){
        if(!Double.isFinite(actual)||Math.abs(actual-expected)>1e-9)throw new AssertionError(label+": "+actual+" != "+expected);
    }
    private static double[] rawPose(int kind,double t){
        double[] v=new double[82];v[0]=kind;v[1]=t;v[2]=-1;v[6]=0;v[8]=1;
        v[9]=.12;v[11]=6;v[12]=.84;v[13]=.85;v[14]=6;v[72]=1.0;
        for(int i=0;i<4;i++){
            int a=15+7*i,b=43+7*i;
            v[a]=v[b]=.55;v[a+1]=1.4-i*.25;v[b+1]=1.0-i*.25;v[a+2]=v[b+2]=6+(i%2==0?-.195:.195);
            v[a+3]=v[b+3]=-1;v[a+6]=v[b+6]=1;
        }
        return v;
    }
    private static void checkRawPoseSchedule(){
        double[] v=rawPose(3,.035+(.55-.035)*.25);
        NativeTraversalPose pose=NativeTraversalPose.Companion.decode(v);
        near(pose.contact(0).getHold().getPoint()[0],.55-.13*Math.sin(.2*Math.PI),"moving palm clearance");
        near(pose.contact(0).getHold().getPoint()[1],1.08,"moving palm progress");
        near(pose.contact(1).getHold().getPoint()[1],v[23],"retained palm target");
        near(pose.contact(0).getWeight(),1,"moving contact weight");
        near(pose.contact(3).getHold().getPoint()[1],v[65],"moving foot before swing");
        near(v[16],1.4,"immutable raw holds");
        pose=NativeTraversalPose.Companion.decode(rawPose(2,0));
        near(pose.contact(0).getWeight(),0,"latch begins with zero weight");
        pose=NativeTraversalPose.Companion.decode(rawPose(2,1));
        near(pose.contact(3).getWeight(),1,"latch completes with both feet");
        v=rawPose(1,.75);
        for(int i=43;i<71;i++)v[i]=0;
        for(int i=0;i<2;i++){int a=15+i*7;v[a+3]=0;v[a+4]=1;}
        for(int i=2;i<4;i++)v[15+i*7+6]=0;
        pose=NativeTraversalPose.Companion.decode(v);
        near(pose.contact(0).getWeight(),.104,"mantle palm release");
        NativeTraversalPose.Plant plant=pose.plant(0,.1,2.0,null,(x,z,y)->.85);
        near(plant.getBlend(),.5,"mantle plant progress");
        near(plant.getAnkle()[1],.95,"mantle target actual floor");
        near(plant.getArc(),.13,"mantle arc added after interpolation");
        v[1]=.5;pose=NativeTraversalPose.Companion.decode(v);
        NativeTraversalPose.Tread tread=pose.tread(0.0);
        if(tread==null||!tread.getGuarded()||!tread.getWaist())throw new AssertionError("Source guarded waist tread");
        plant=pose.plant(0,.1,.6,tread,(x,z,y)->x>.55?.85:0.0);
        if(plant.getAnkle()[1]>.46+1e-9)throw new AssertionError("Ankle exceeded guarded hip clearance");
        v=rawPose(4,.75);
        for(int i=15;i<43;i++)v[i]=0;
        pose=NativeTraversalPose.Companion.decode(v);
        near(pose.contact(0).getWeight(),0,"crest releases previous palm");
        near(pose.contact(3).getWeight(),0,"crest releases previous foot");
        plant=pose.plant(0,.1,2.0,null,(x,z,y)->.85);
        near(plant.getAnkle()[1],1.08,"crest arc on destination");
        near(plant.getArc(),0,"crest arc not applied twice");
        android.util.Log.i("SERNBELD","PASS native source traversal contact and landing schedule");
    }
    private static void checkVisualRoot(){
        double[] before=new double[13],after=new double[13];
        before[3]=10;after[3]=11;after[0]=.04;after[1]=.22;
        NativeVisualRoot root=new NativeVisualRoot();
        near(root.root(after,before,.25,1.0/120,null,(x,z,y)->-Double.POSITIVE_INFINITY)[0],.01,"sub-tick position");
        after[8]=1;
        near(root.root(after,before,.25,1.0/120,null,(x,z,y)->.22)[1],.22,"exact floor clamp");
        root.reset();after[3]=4;after[0]=5;
        near(root.root(after,before,.25,1.0/120,null,(x,z,y)->0.0)[0],5,"rewind discontinuity");
        NativeVisualRoot.Support support=NativeVisualRoot.Companion.sample(new double[]{0,.22,0},.22,2.6,0,(x,z,y)->x<0?0.0:.22);
        near(support.getY(),.132,"five-sample tread support");
        if(!support.getStepped())throw new AssertionError("Tread support must mark step");
        near(NativeVisualRoot.Companion.correction(java.util.Arrays.asList(-.12,.2),true),.04,"mixed body support");
        NativeVisualRoot.Height y=NativeVisualRoot.Companion.smooth(0,0,.22,1.0/60,2.6);
        if(y.getY()<=0||y.getY()>.04+1e-9)throw new AssertionError("Critically damped step height "+y.getY());
        double[] v=rawPose(3,.7);v[4]=.4;v[5]=.2;
        NativeTraversalPose raw=NativeTraversalPose.Companion.decode(v).atRender(0.0);
        near(raw.getT(),.7-1.0/60,"interpolated action phase");
        double u=(raw.getT()-.26)/.74;u=u*u*(3-2*u);
        near(raw.body()[0],v[9]+(v[12]-v[9])*u,"source climb root");
        near(raw.lean(),.2+.2*u,"source lean");
        double[][] angles=raw.jointAngles(null);
        near(angles[0][0],-4,"source waist");
        near(angles[0][1],-Math.sin(raw.getT()*Math.PI)*5,"source waist twist");
    }
    @Override public void onStart() {
        Bundle result=new Bundle();int code=Activity.RESULT_CANCELED;
        try {
            checkRawPoseSchedule();checkVisualRoot();NativePoseCheck.verify(getTargetContext());
            Intent intent=new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity=startActivitySync(intent);
            State start=await(s->s.tick>=2,"GLES/JNI startup");
            {
                // The real camera gesture re-bases both the fixed pad and the
                // floating stick. Measure displacement on the committed authority.
                final double yaw=dragView(true,false,false);
                final State origin=await(s->s.tick>start.tick+10,"rotated camera");
                holdPad(.5f,.05f,750);
                final State forward=await(s->Math.hypot(s.x-origin.x,s.z-origin.z)>.35,"rotated forward pad");
                double dx=forward.x-origin.x,dz=forward.z-origin.z;
                if(dx*(-Math.sin(yaw))+dz*(-Math.cos(yaw))<.30||Math.abs(dx*Math.cos(yaw)-dz*Math.sin(yaw))>.15)throw new AssertionError("Camera-relative forward: "+dx+","+dz+" yaw "+yaw);
                final State stickOrigin=await(s->s.tick>forward.tick+60,"pad release");
                dragView(false,false,true);
                final State stickEnd=await(s->Math.hypot(s.x-stickOrigin.x,s.z-stickOrigin.z)>.35,"floating stick move");
                dx=stickEnd.x-stickOrigin.x;dz=stickEnd.z-stickOrigin.z;
                if(dx*Math.cos(yaw)-dz*Math.sin(yaw)<.30||Math.abs(dx*Math.sin(yaw)+dz*Math.cos(yaw))>.15)throw new AssertionError("Camera-relative floating stick: "+dx+","+dz+" yaw "+yaw);
                final State stickSettled=await(s->s.tick>stickEnd.tick+60,"stick release");
                State stillStick=await(s->s.tick>stickSettled.tick+30,"stick idle");
                if(Math.hypot(stillStick.x-stickSettled.x,stillStick.z-stickSettled.z)>.04)throw new AssertionError("Floating stick remained held");
                android.util.Log.i("SERNBELD","PASS Android real rotated fixed pad and floating stick");
            }
            closeActivity();activity=startActivitySync(intent);
            State flatStart=await(s->s.tick>=2,"fresh unrotated preview");
            holdPad(.5f,.95f,900);
            State moved=await(s->s.z>flatStart.z+.20,"held touch did not move");
            State still=await(s->s.tick>=moved.tick+60,"settle");
            click("Save");State saved=await(s->s.message.contains("Saved"),"save");
            holdPad(.95f,.5f,900);
            State side=await(s->s.x>saved.x+.20,"side touch did not move");
            await(s->s.tick>=side.tick+60,"settle after touch");
            click("Load");
            State restored=await(s->s.message.contains("Restored"),"load");
            if(Math.hypot(restored.x-saved.x,restored.z-saved.z)>.05)throw new AssertionError("restore position");
            click("Jump");await(s->s.y>restored.y+.15,"jump");
            await(s->Math.abs(s.y-restored.y)<.03,"land");
            runOnMainSync(activity::finish);waitForIdleSync();
            long closeDeadline=SystemClock.uptimeMillis()+5000;
            while(!activity.isDestroyed()&&SystemClock.uptimeMillis()<closeDeadline)SystemClock.sleep(50);
            if(!activity.isDestroyed())throw new AssertionError("Old Activity not destroyed");
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("motionLab",true).putExtra("profilePose",true));
            await(s->s.tick>=2&&s.message.contains("Studio 47 bones"),"native pivot fixture startup");
            // V10 is a geometry-only preview. Exercise the actual avatar in
            // the authored lab using low-amplitude real analog input (<.55 m/s).
            holdPad(.57f,.5f,1000);
            holdPad(.43f,.5f,1000);
            State turnEvidence=await(s->metric(s,"pivot")>0,"actual movement-driven pivot on authored native rig");
            android.util.Log.i("SERNBELD","PASS actual pivot / profile "+turnEvidence.message);
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("motionLab",true).putExtra("profilePose",true));
            State lab=await(s->s.tick>=2&&s.message.startsWith("Original motion-lab subset")&&s.message.contains("Studio 47 bones"),"authored lab and native Studio startup");
            holdPadUntil(.95f,.5f,s->s.x>lab.x+7.6,"lab waist ledge approach");
            State mantle=holdPadUntil(.5f,.95f,s->s.message.contains(" / mantle")&&s.message.contains(" / raw pose 1")&&s.message.matches(".* / IK [2-4] err [0-9]+\\.[0-9]+.*"),"live raw-action mantle IK");
            State landed=await(s->s.message.contains("ground/air")&&Math.abs(s.y-.85)<.025,"mantle landing");
            Matcher hinges=Pattern.compile("posed (\\d+) hinge (\\d+\\.\\d+) limit (\\d+\\.\\d+)").matcher(landed.message);
            if(!hinges.find()||Integer.parseInt(hinges.group(1))<2||Double.parseDouble(hinges.group(2))>.003||Double.parseDouble(hinges.group(3))>.003)throw new AssertionError("Final posed anatomical constraint: "+landed.message);
            Matcher contact=Pattern.compile("wrist (\\d+) (\\d+\\.\\d+) sole (\\d+) (\\d+\\.\\d+)").matcher(landed.message);
            if(!contact.find()||Integer.parseInt(contact.group(1))<1||Integer.parseInt(contact.group(3))<1)throw new AssertionError("Missing final pose contact evidence: "+landed.message);
            android.util.Log.i("SERNBELD","NATIVE_FINAL_MANTLE "+landed.message);
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("motionLab",true).putExtra("profilePose",true));
            await(s->s.tick>=2&&s.message.contains(" / visual "),"native visual root startup");
            holdPadUntil(.05f,.5f,s->s.x<-11.55,"original stairs approach");
            State stair=holdPadUntil(.5f,.95f,s->s.y>2.60&&s.z>18.2,"original 12-step stairs");
            State stairRest=await(s->s.tick>stair.tick+60&&s.y>2.60,"stair stationary support");
            Matcher visual=Pattern.compile("visual (-?\\d+\\.\\d+) (-?\\d+\\.\\d+) (-?\\d+\\.\\d+) renderY (-?\\d+\\.\\d+)").matcher(stairRest.message);
            if(!visual.find()||Math.abs(Double.parseDouble(visual.group(4))-stairRest.y)>.02||Math.abs(Double.parseDouble(visual.group(2))-stairRest.y)>.25)throw new AssertionError("Invalid rendered stair support: "+stairRest.message);
            android.util.Log.i("SERNBELD","NATIVE_FINAL_STAIRS "+stairRest.message);
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","starter"));
            State starter=await(s->s.tick>=2&&s.message.startsWith("Original starter terrain")&&s.message.contains("Studio 47 bones")&&s.x<-800&&s.y>0,"starter terrain startup");
            holdPadUntil(.95f,.5f,s->s.x>starter.x+.8,"starter terrain movement");
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","town"));
            State town=await(s->s.tick>=2&&s.message.startsWith("Original town corridor")&&s.message.contains("Studio 47 bones")&&s.message.matches(".* / chunks [1-9][0-9]*/[1-9][0-9]*.*"),"town startup and streamed chunk");
            holdPadUntil(.95f,.5f,s->s.x>town.x+.8,"town movement");
            if(view(s->s.equals("Interact"))==null)throw new AssertionError("Missing town interaction UI");
            closeActivity();
            final int smith=prepareTownResidentSave();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","town"));
            await(s->s.tick>=2&&s.message.startsWith("Original town corridor"),"town cold startup");
            click("Load");
            State named=await(s->s.message.contains("nearby "+smith)&&s.message.matches(".* / residents [1-4] /.*")&&s.message.matches(".* / interior [12] detail [1-9][0-9]*.*"),"original resident model and actual V10 interior detail upload");
            final State settled=await(this::chunksSettled,"smith region chunks settled");
            final int oldEvicted=metric(settled,"evicted");
            writeTownSave(farTownSave);click("Load");
            State far=await(s->Math.hypot(s.x-settled.x,s.z-settled.z)>145&&metric(s,"evicted")>oldEvicted&&chunksSettled(s),"actual far region chunk eviction");
            final int farLoads=metric(far,"loaded");
            writeTownSave(nearTownSave);click("Load");
            State returned=await(s->s.message.contains("nearby "+smith)&&metric(s,"loaded")>farLoads&&chunksSettled(s),"actual returning region chunk reload");
            writeTownSave(gatherTownSave);click("Load");
            await(s->s.message.contains("Restored")&&Math.hypot(s.x-returned.x,s.z-returned.z)>5,"source gather fixture restore");
            click("Gather");await(s->s.message.contains("Gathered"),"real Android gather command");
            if(view(s->s.equals("Inventory / Trade"))==null)throw new AssertionError("Missing economy UI");
            click("Save");await(s->s.message.contains("Saved"),"gather persistence");
            android.util.AtomicFile file=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-town-v9.save"));
            String persisted=new String(file.readFully(),java.nio.charset.StandardCharsets.UTF_8);
            String[] ledger=persisted.substring(persisted.indexOf("SBLEDGER2 ")).split("\\n");int wallets=Integer.parseInt(ledger[1]),lotOffset=2+wallets,lotCount=Integer.parseInt(ledger[lotOffset]);boolean found=false;
            for(int i=0;i<lotCount;i++){String[] r=ledger[lotOffset+1+i].split(" ");if(r.length==5&&r[1].equals("1")&&r[2].equals("1")&&Integer.parseInt(r[4])>=1)found=true;}
            if(!found)throw new AssertionError("Gathered lot not persisted");
            if(!persisted.contains("SBKNOW1 1\n1 1\n"))throw new AssertionError("Committed gathering knowledge not persisted");
            writeTownSave(nearTownSave);click("Load");await(s->s.message.contains("nearby "+smith)&&s.message.contains("Restored"),"restore original smith");
            click("Interact");await(s->s.message.contains("Interacted: "+smith),"source dialogue UI");
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter"));
            State combat=await(s->s.tick>=2&&s.message.startsWith("Original skeletal encounter")&&s.message.matches(".* / enemy meshes [1-9][0-9]* /.*"),"encounter startup");
            Pattern enemy=Pattern.compile("enemy pos (-?\\d+\\.\\d+) (-?\\d+\\.\\d+)");
            for(int i=0;i<60&&!combat.message.contains(" mana 1 collect ");i++){
                Matcher m=enemy.matcher(combat.message);if(!m.find())throw new AssertionError(combat.message);
                double dx=Double.parseDouble(m.group(1))-combat.x,dz=Double.parseDouble(m.group(2))-combat.z;
                if(Math.hypot(dx,dz)>1.18){
                    double len=Math.hypot(dx,dz);holdPad((float)(.5+.43*dx/len),(float)(.5+.43*dz/len),180);
                }else SystemClock.sleep(180);
                combat=await(s->s.tick>=2,"encounter approach");
            }
            await(s->s.message.matches(".* / reaction [1-4] age .*"),"actual incoming contact reaction");
            await(s->s.message.contains(" mana 1 collect "),"mana thrust available");
            click("Composite thrust");click("Save");await(s->s.message.contains("Saved"),"encounter save");
            android.util.AtomicFile combatFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-v1.save"));
            String midCast=new String(combatFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
            if(!midCast.contains("SBENCOUNTER2 "))throw new AssertionError("Composite cast not persisted");
            click("Load");await(s->s.message.contains("Restored"),"encounter restore");
            for(int i=0;i<20;i++){
                State s=await(v->v.tick>=2,"encounter progress");
                if(s.message.contains("enemy HP 0.0"))break;
                if(s.message.contains(" mana 1 collect "))click("Mana thrust");
                else if(s.message.contains(" attack 1 "))click("Thrust");
                else{
                    Matcher m=enemy.matcher(s.message);if(!m.find())throw new AssertionError(s.message);
                    double dx=Double.parseDouble(m.group(1))-s.x,dz=Double.parseDouble(m.group(2))-s.z,len=Math.hypot(dx,dz);
                    if(len>1.4)holdPad((float)(.5+.43*dx/len),(float)(.5+.43*dz/len),120);
                }
                SystemClock.sleep(650);
            }
            await(s->s.message.contains("enemy HP 0.0")&&s.message.contains(" collect 1 "),"encounter defeat and pickup reach");
            click("Collect loot");await(s->s.message.contains(" loot 2 "),"real encounter pickup");
            click("Save");await(s->s.message.contains("Saved"),"loot save");
            click("Load");await(s->s.message.contains("Restored")&&s.message.contains(" loot 2 "),"loot restored");
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-group"));
            await(s->s.tick>=2&&s.message.startsWith("Original skeletal group")&&s.message.contains(" actors 2 living 2 "),"group startup");
            click("Aimed combo");click("Save");
            await(s->s.message.contains("Saved"),"aimed cast save");
            android.util.AtomicFile aimFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-group-v1.save"));
            String aimedSave=new String(aimFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
            if(!aimedSave.contains("SBAIM1 "))throw new AssertionError("Committed directional cast not persisted");
            click("Load");await(s->s.message.contains("Restored"),"aimed cast restore");
            await(s->s.message.contains(" / aim 0 target 0 stage 0 approach 0"),"aimed recovery");
            closeActivity();activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-group"));
            await(s->s.tick>=2&&s.message.startsWith("Original skeletal group")&&s.message.contains(" actors 2 living 2 "),"fresh group after aim");
            click("Dodge");click("Save");
            await(s->s.message.contains("Saved")&&s.message.matches(".* SP 8[67]\\.\\d+ .*"),"actual dodge cost");
            android.util.AtomicFile groupFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-group-v1.save"));
            String dodgeSave=new String(groupFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
            if(!dodgeSave.contains("SBDODGE1 "))throw new AssertionError("Dodge not persisted");
            click("Load");await(s->s.message.contains("Restored"),"dodge restore");
            closeActivity();activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-group"));
            await(s->s.tick>=2&&s.message.startsWith("Original skeletal group")&&s.message.contains(" actors 2 living 2 "),"fresh group after dodge");
            Pattern dropPattern=Pattern.compile("drop pos (-?\\d+\\.\\d+) (-?\\d+\\.\\d+)");
            Pattern mpPattern=Pattern.compile(" MP (\\d+\\.\\d+)");
            for(int i=0;i<90;i++){
                State s=await(v->v.tick>=2,"group progress");if(s.message.contains(" loot 4 "))break;
                Matcher mp=mpPattern.matcher(s.message);if(!mp.find())throw new AssertionError(s.message);
                if(s.message.contains(" collect 1 "))click("Collect loot");
                else if(s.message.contains(" attack 1 ")&&Double.parseDouble(mp.group(1))>=40)click("Focused thrust (40 MP)");
                else if(s.message.contains(" mana 1 collect "))click("Mana thrust");
                else if(s.message.contains(" attack 1 "))click("Thrust");
                else if(s.message.contains("phase -1.000")){
                    Matcher m=(s.message.contains(" drops 1 ")||s.message.contains(" drops 2 ")?dropPattern:enemy).matcher(s.message);if(!m.find())throw new AssertionError(s.message);
                    double dx=Double.parseDouble(m.group(1))-s.x,dz=Double.parseDouble(m.group(2))-s.z,len=Math.hypot(dx,dz);
                    if(len>1.18)holdPad((float)(.5+.43*dx/len),(float)(.5+.43*dz/len),120);
                }
                SystemClock.sleep(170);
            }
            await(s->s.message.contains(" loot 4 ")&&s.message.contains(" actors 2 living 0 drops 0 "),"group defeat and independent loot");
            click("Save");await(s->s.message.contains("Saved"),"group save");
            click("Load");await(s->s.message.contains("Restored")&&s.message.contains(" loot 4 "),"group restore");
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-wand"));
            await(s->s.tick>=2&&s.message.startsWith("Original equipped wand group")&&s.message.contains(" actors 2 living 2 "),"equipped wand startup");
            Pattern totalHp=Pattern.compile("total enemy HP (\\d+\\.\\d+)");
            for(String spell:new String[]{"Nova (25 MP)","Thunder (25 MP)"}){
                // A HUD sample can predate a locked reaction. Retry only a
                // command proven rejected for that reason on the authority GL
                // thread, never a missing save after an accepted cast.
                Pattern commandTick=Pattern.compile("\\[cast@(\\d+)\\]");
                long lastCommand=-1;double acceptedHp=-1;boolean castAccepted=false;
                for(int attempt=0;attempt<4;attempt++){
                    State wandState=await(s->s.tick>=2,"equipped action approach");
                    for(int i=0;i<65&&!wandState.message.contains(" mana 1 collect ");i++){
                        Matcher m=enemy.matcher(wandState.message);if(!m.find())throw new AssertionError(wandState.message);
                        double dx=Double.parseDouble(m.group(1))-wandState.x,dz=Double.parseDouble(m.group(2))-wandState.z,len=Math.hypot(dx,dz);
                        if(len>1.35)holdPad((float)(.5+.43*dx/len),(float)(.5+.43*dz/len),150);
                        else SystemClock.sleep(150);
                        wandState=await(s->s.tick>=2,"equipped action progress");
                    }
                    wandState=await(s->s.message.contains(" mana 1 collect "),"equipped action eligible");
                    Matcher hpMatcher=totalHp.matcher(wandState.message);if(!hpMatcher.find())throw new AssertionError(wandState.message);
                    final double hpBefore=Double.parseDouble(hpMatcher.group(1));
                    final long prior=lastCommand;
                    clickTogether(spell,"Save");
                    State castSaved=await(s->{
                        Matcher t=commandTick.matcher(s.message);
                        return s.message.contains("Saved; "+spell)&&t.find()&&Long.parseLong(t.group(1))>prior;
                    },"equipped cast command and save "+spell);
                    Matcher t=commandTick.matcher(castSaved.message);if(!t.find())throw new AssertionError(castSaved.message);
                    lastCommand=Long.parseLong(t.group(1));
                    android.util.AtomicFile wandFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-wand-v1.save"));
                    String cast=new String(wandFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
                    // An immediate save can precede or follow the authored cue.
                    // Require an actual active authored cast, not a generic save.
                    boolean active=(spell.startsWith("Nova")?cast.contains("SBAIM4 "):
                        (cast.contains("SBAIM3 ")||cast.contains("SBAIM2 ")))&&cast.contains("SBENCOUNTER2 ");
                    if(active&&castSaved.message.contains(spell+" accepted")){
                        acceptedHp=hpBefore;castAccepted=true;break;
                    }
                    if(!active&&castSaved.message.contains(spell+" blocked by reaction")&&cast.contains("SBREACTION1 ")){
                        android.util.Log.i("SERNBELD","Confirmed reaction-blocked command "+spell+" at "+lastCommand+"; retrying after recovery");
                        await(s->s.message.contains(" / reaction 0 "),"reaction recovery before retry");
                        continue;
                    }
                    StringBuilder tags=new StringBuilder();
                    for(String row:cast.split("\\n"))if(row.startsWith("SB"))tags.append(row.split(" ",2)[0]).append(' ');
                    throw new AssertionError("Authored cast not persisted "+spell+"; eligible="+wandState.message+"; saved="+castSaved.message+"; tags="+tags);
                }
                if(!castAccepted)throw new AssertionError("No accepted cast after four reaction-blocked attempts: "+spell);
                final double hp=acceptedHp;
                click("Load");await(s->s.message.contains("Restored"),"equipped cast restore "+spell);
                await(s->{Matcher m=totalHp.matcher(s.message);return m.find()&&Double.parseDouble(m.group(1))<hp;},"equipped contact "+spell);
                await(s->s.message.contains(" / aim 0 target 0 stage 0 approach 0"),"equipped recovery "+spell);
            }
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-pose"));
            await(s->s.tick>=2&&s.message.startsWith("Source sampled pose encounter")&&s.message.contains("enemy meshes "),"sampled pose scene startup");
            click("Save");await(s->s.message.contains("Saved"),"sampled pose scene save");
            android.util.AtomicFile poseFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-pose-v1.save"));
            if(!new String(poseFile.readFully(),java.nio.charset.StandardCharsets.UTF_8).startsWith("SBSAVE6 "))throw new AssertionError("Missing sampled pose save");
            click("Load");await(s->s.message.contains("Restored"),"sampled pose scene restore");
            closeActivity();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-pose-full"));
            await(s->s.tick>=2&&s.message.startsWith("Source full-body pose encounter")&&s.message.contains("enemy meshes "),"full-body pose scene startup");
            click("Save");await(s->s.message.contains("Saved"),"full-body pose scene save");
            android.util.AtomicFile fullFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-pose-full-v1.save"));
            if(!new String(fullFile.readFully(),java.nio.charset.StandardCharsets.UTF_8).startsWith("SBSAVE6 "))throw new AssertionError("Missing full-body pose save");
            click("Load");await(s->s.message.contains("Restored"),"full-body pose scene restore");
            closeActivity();
            final String liveAdmission=prepareLiveAdmissionSave();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-pose-live"));
            await(s->s.tick>=2&&s.message.startsWith("Source live pose encounter")&&s.message.matches(".* / live pose parts [1-9][0-9]*.*"),"live pose matrices startup");
            click("Save");await(s->s.message.contains("Saved"),"live pose save");
            android.util.AtomicFile liveFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-pose-live-v1.save"));
            if(!new String(liveFile.readFully(),java.nio.charset.StandardCharsets.UTF_8).startsWith("SBSAVE6 "))throw new AssertionError("Missing live pose save");
            click("Load");await(s->s.message.contains("Restored"),"live pose restore");
            writePoseSave(liveFile,fullFile.readFully());click("Load");await(s->s.message.contains("Restored"),"live predecessor restore");
            click("Save");await(s->s.message.contains("Saved"),"live predecessor resave");
            String migrated=new String(liveFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
            org.json.JSONObject liveMeta=new org.json.JSONObject(new String(readAsset("encounter-pose-live/scene.json"),java.nio.charset.StandardCharsets.UTF_8));
            if(!migrated.startsWith("SBSAVE6 "+liveMeta.getString("identity")+" "))throw new AssertionError("Migration did not save new identity");
            writePoseSave(liveFile,liveAdmission.getBytes(java.nio.charset.StandardCharsets.UTF_8));click("Load");
            State liveDraw=await(s->s.message.contains("Restored")&&metric(s,"live action frames")>=2&&metric(s,"live action changes")>=1,"actual active live GLES draw");
            android.util.Log.i("SERNBELD","LIVE_ACTIVE_DRAW "+liveDraw.message);
            closeActivity();
            String equippedReady=prepareEquippedReadySave();
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("sceneMode","encounter-pose-live-equipped"));
            await(s->s.tick>=2&&s.message.startsWith("Source equipped live pose encounter")&&metric(s,"equipment record")>0&&metric(s,"equipment draws")>0,"owned equipment source GLB draw");
            android.util.AtomicFile equippedFile=new android.util.AtomicFile(new java.io.File(getTargetContext().getFilesDir(),"authority-encounter-pose-live-equipped-v1.save"));
            boolean drawn=false;
            for(int attempt=0;attempt<3&&!drawn;attempt++){
                writePoseSave(equippedFile,equippedReady.getBytes(java.nio.charset.StandardCharsets.UTF_8));click("Load");
                await(s->s.message.contains("Restored")&&s.message.contains(" attack 1 "),"owned equipment action ready");
                clickTogether("Thrust","Save");
                State acted=await(s->s.message.contains("Saved"),"owned equipment save");
                String equippedSaved=new String(equippedFile.readFully(),java.nio.charset.StandardCharsets.UTF_8);
                if(!equippedSaved.contains("SBWEAPONS1 ")||!equippedSaved.contains("training_sword"))throw new AssertionError("Owned equipment not persisted");
                if(metric(acted,"equipment active frames")>0||!acted.message.contains("phase -1.000")){
                    State active=await(s->metric(s,"equipment active frames")>=2&&metric(s,"equipment active changes")>=1,"actual active player equipment draw");
                    android.util.Log.i("SERNBELD","EQUIPPED_ACTIVE_DRAW "+active.message);drawn=true;
                }
            }
            if(!drawn)throw new AssertionError("No accepted equipped action draw");
            click("Load");await(s->s.message.contains("Restored")&&metric(s,"equipment record")>0&&metric(s,"equipment draws")>0,"owned equipment restore");
            result.putString("stream","PASS Android actual owned source equipment draw / active hand matrices / independent save restore\nPASS Android actual active live pose draw / changing matrices / predecessor migration\nPASS Android source live pose matrices / independent save restore\nPASS Android source full-body pose scene / independent save restore\nPASS Android source sampled pose scene / independent save restore\nPASS native source traversal contact, authored rig matrices, visual root and actual stair support / final posed hinge constraints: "+landed.message+"\nPASS native actual movement-driven pivot: "+turnEvidence.message+"\nPASS native actual stair profile: "+stairRest.message+"\nPASS Android actual equipped Nova and Thunder and restore\nPASS Android aimed combo control and canonical restore\nPASS Android actual dodge UI, resource and restore\nPASS Android actual original group and two rewards restore\nPASS Android actual source composite encounter and loot restore\nPASS Android actual gather UI and committed lot save\nPASS Android actual cross-region chunk eviction and reload: "+returned.message+"\nPASS Android named resident rendering, dialogue and actual V10 interior detail: "+named.message+"\nPASS Android original town corridor startup and movement\nPASS Android authored lab scene and ledge traversal\nPASS Android authority-contact IK and mantle: "+mantle.message+"\nPASS Android original starter tile\nPASS Android Activity / GLES draw / JNI / held touch / jump / local save and restore\n");
            code=Activity.RESULT_OK;
        }catch(Throwable e){result.putString("stream","FAIL "+e.toString()+"\n");}
        finally{
            if(activity!=null)runOnMainSync(activity::finish);
            finish(code,result);
        }
    }
}
