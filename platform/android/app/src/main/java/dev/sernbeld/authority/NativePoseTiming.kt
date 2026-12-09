package dev.sernbeld.authority
import java.util.Locale

/** Measured presentation wall time (including driver stalls), not an FPS
 * estimate. Optional synchronized submission measures actual model draws. */
internal class NativePoseTiming {
    private class Bucket{
        var n=0L;var cpu=0L;var submit=0L;var syncN=0L;var sync=0L;var maximum=0L
        val bins=LongArray(257)
        fun record(p:Long,d:Long,g:Long?){
            n++;cpu+=p;submit+=d;maximum=maxOf(maximum,p+d)
            bins[((p+d)/250000L).coerceIn(0,256).toInt()]++
            if(g!=null){syncN++;sync+=g}
        }
        fun report():String{
            if(n==0L)return "0,0,0,0,0,0,0"
            val rank=(n*95+99)/100;var count=0L;var i=0
            while(i<bins.lastIndex){count+=bins[i];if(count>=rank)break;i++}
            return String.format(Locale.ROOT,"%d,%.3f,%.3f,%.3f,%.3f,%d,%.3f",n,cpu/1e6/n,submit/1e6/n,if(i==bins.lastIndex)maximum/1e6 else (i+1)*.25,maximum/1e6,syncN,if(syncN>0)sync/1e6/syncN else 0.0)
        }
    }
    private val buckets=Array(3){Bucket()}
    fun sample(mode:Int)=buckets[mode].n%16L==0L
    fun record(mode:Int,pose:Long,submission:Long,synchronized:Long?)=buckets[mode].record(pose,submission,synchronized)
    fun report()="ground "+buckets[0].report()+" pivot "+buckets[1].report()+" traversal "+buckets[2].report()
}
