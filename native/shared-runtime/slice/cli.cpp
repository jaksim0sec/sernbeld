#include "host.h"
#include <fstream>
#include <iostream>
#include <iomanip>
#include <iterator>
#include <string>
#include <chrono>
static std::string read(const std::string& p){std::ifstream f(p,std::ios::binary);return {std::istreambuf_iterator<char>(f),{}};}
int main(int argc,char** argv){
 if(argc!=2)return 1;std::string dir=argv[1];
 auto script=read(dir+"/movement.js"),scene=read(dir+"/scene.json"),glb=read(dir+"/blacksmith.glb");
 auto t=std::chrono::steady_clock::now();
 if(!slice_init(script.data(),script.size(),scene.data(),scene.size(),glb.data(),glb.size())){std::cerr<<slice_error()<<"\n";slice_close();return 2;}
 std::cerr<<"vertices="<<slice_vertex_count()<<" init_ms="<<std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-t).count()<<"\n";
 double x,z;int run,jump;
 std::cout<<std::setprecision(17);
 while(std::cin>>x>>z>>run>>jump){
  if(!slice_step(x,z,run,jump)){std::cerr<<slice_error()<<"\n";slice_close();return 3;}
  const double* s=slice_state();for(int i=0;i<9;i++)std::cout<<(i?" ":"")<<s[i];std::cout<<"\n";
 }
 slice_close();
}
