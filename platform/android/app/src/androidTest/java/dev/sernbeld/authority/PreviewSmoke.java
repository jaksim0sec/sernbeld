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
            TextView v=find(activity.getWindow().getDecorView(),s->s.startsWith("Original V10 geometry")||s.startsWith("Original motion-lab subset")||s.startsWith("Authority ")||s.startsWith("Loading original"));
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
    private void holdPad(float px,float py,long duration) {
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
    @Override public void onStart() {
        Bundle result=new Bundle();int code=Activity.RESULT_CANCELED;
        try {
            Intent intent=new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            activity=startActivitySync(intent);
            State start=await(s->s.tick>=2,"GLES/JNI startup");
            holdPad(.5f,.95f,900);
            State moved=await(s->s.z>start.z+.20,"held touch did not move");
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
            activity=startActivitySync(new Intent(getTargetContext(),AuthorityActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("motionLab",true));
            State lab=await(s->s.tick>=2&&s.message.startsWith("Original motion-lab subset")&&s.message.contains("Studio 47 bones"),"authored lab and native Studio startup");
            holdPad(.95f,.5f,1050);
            await(s->s.x>lab.x+1.4,"lab east movement");
            holdPad(.5f,.95f,3200);
            await(s->s.y>.4,"authored lab ledge");
            result.putString("stream","PASS Android authored lab scene and ledge traversal\nPASS Android Activity / GLES draw / JNI / held touch / jump / local save and restore\n");
            code=Activity.RESULT_OK;
        }catch(Throwable e){result.putString("stream","FAIL "+e.toString()+"\n");}
        finally{
            if(activity!=null)runOnMainSync(activity::finish);
            finish(code,result);
        }
    }
}
