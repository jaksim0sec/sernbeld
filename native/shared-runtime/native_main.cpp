#include <iostream>
#include <vector>
#include <chrono>
#include <cstdint>
#include <algorithm>
extern "C" int sb_query(const double*,int,const double*,int32_t*,int);
int main(){
  int n,q,cap;
  if(!(std::cin>>n>>q>>cap)||n<1||q<1||cap<1)return 1;
  std::vector<double> nodes(8LL*n),boxes(6LL*q);
  std::vector<int32_t> out(cap);
  for(auto& v:nodes)if(!(std::cin>>v))return 2;
  for(auto& v:boxes)if(!(std::cin>>v))return 2;
  for(int i=0;i<q;i++){
    int k=sb_query(nodes.data(),n,boxes.data()+6LL*i,out.data(),cap);
    if(k<0)return 3;
    std::cout<<k;for(int j=0;j<k;j++)std::cout<<' '<<out[j];std::cout<<'\n';
  }
  std::vector<double> samples; long long checksum=0;
  for(int s=0;s<35;s++){
    auto a=std::chrono::steady_clock::now();
    for(int i=0;i<q;i++)checksum+=sb_query(nodes.data(),n,boxes.data()+6LL*i,out.data(),cap);
    auto b=std::chrono::steady_clock::now();
    if(s>=5)samples.push_back(std::chrono::duration<double,std::milli>(b-a).count());
  }
  std::sort(samples.begin(),samples.end());
  std::cerr<<"native batch p50="<<samples[15]<<"ms p95="<<samples[28]<<"ms checksum="<<checksum<<"\n";
}
