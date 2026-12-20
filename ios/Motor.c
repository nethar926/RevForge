#include "Motor.h"
#include <stdatomic.h>
#include <stdlib.h>
#include <math.h>
struct Motor {
    _Atomic float rpm, load;
    _Atomic int click;
    float sr, phase, rev, pedal, env, age, hp, prev, body, fade;
    float pipe[2048];
    unsigned pos, length, slot, noise;
};
Motor *RFCreate(double rate) {
    if (!(rate>=8000 && rate<=192000)) return NULL;
    Motor *m=calloc(1,sizeof(*m));
    if (!m) return NULL;
    m->sr=rate; m->rev=800; m->length=(unsigned)(rate*.0062);
    m->noise=77; m->age=1;
    atomic_init(&m->rpm,800); atomic_init(&m->load,0); atomic_init(&m->click,0);
    return m;
}
void RFDelete(Motor *m){free(m);}
void RFDrive(Motor *m,float rpm,float load){
    atomic_store(&m->rpm,fminf(7200,fmaxf(760,rpm)));
    atomic_store(&m->load,fminf(1,fmaxf(0,load)));
}
void RFClick(Motor *m){atomic_store(&m->click,1);}
void RFRender(Motor *m,float *out,uint32_t frames){
    const float rpm=atomic_load(&m->rpm),load=atomic_load(&m->load);
    if(atomic_exchange(&m->click,0))m->age=0;
    const float dt=1/m->sr, dc=expf(-176*dt);
    static const float gains[]={1,.94f,1.08f,.98f,.92f,1.04f};
    for(uint32_t i=0;i<frames;i++){
        m->rev+=(rpm-m->rev)*dt*25;
        m->pedal+=(load-m->pedal)*dt*54;
        m->phase+=m->rev*dt/20;
        if(m->phase>=1){
            m->phase-=1;
            m->env=gains[m->slot]*(.36f+.64f*m->pedal);
            m->slot=(m->slot+1)%6;
        }
        m->noise=m->noise*1664525u+1013904223u;
        float air=(m->noise>>8)*(1.f/8388608)-1;
        float pulse=m->env*(1+.19f*air*m->pedal);
        m->env*=1-dt*(420+480*m->pedal);
        m->body+=(m->pipe[m->pos]-m->body)*fminf(1,dt*7200);
        float y=tanhf(1.6f*pulse-.64f*m->body);
        m->pipe[m->pos]=y;
        m->pos=(m->pos+1)%m->length;
        float x=.56f*y;
        if(m->age<.045f){
            float t=m->age;
            x+=.28f*sinf(6900*t)*expf(-100*t);
            m->age+=dt;
        }
        m->hp=dc*(m->hp+x-m->prev); m->prev=x;
        m->fade=fminf(1,m->fade+dt*6);
        out[i]=m->fade*.7079f*tanhf(m->hp*1.4f);
    }
}
