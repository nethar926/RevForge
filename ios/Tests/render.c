#include "../Motor.h"
#include <math.h>
#include <assert.h>
#include <stdio.h>
int main(void){
    int rates[]={44100,48000,96000};
    for(int k=0;k<3;k++){
        Motor *a=RFCreate(rates[k]),*b=RFCreate(rates[k]);
        float x[128],y[128],max=0;
        for(int i=0;i<4000;i++){
            float load=i<2000?i/2000.f:0;
            RFDrive(a,800+6000*load,load);
            RFDrive(b,800+6000*load,load);
            if(i==500)RFClick(a);
            RFRender(a,x,128);RFRender(b,y,128);
            if(i==500)assert(fabsf(x[5]-y[5])>.01f);
            for(int j=0;j<128;j++){
                assert(isfinite(x[j])&&fabsf(x[j])<=.708f);
                max=fmaxf(max,fabsf(x[j]));
            }
        }
        assert(max>.1);printf("%d Hz, peak %.2f dBFS\n",rates[k],20*log10(max));
        RFDelete(a);RFDelete(b);
    }
}
