export XDG_RUNTIME_DIR=/tmp/pulse-run; mkdir -p $XDG_RUNTIME_DIR; chmod 700 $XDG_RUNTIME_DIR
pulseaudio --kill 2>/dev/null; sleep 1
pulseaudio -n --daemonize=yes --exit-idle-time=-1 --disallow-exit --system=false -L "module-native-protocol-unix" -L "module-null-sink sink_name=kulaklik sink_properties=device.description=SanalKulaklik rate=48000" -L "module-null-sink sink_name=hoparlor sink_properties=device.description=SanalHoparlor rate=48000" -L "module-null-sink sink_name=mikkaynak sink_properties=device.description=MikKaynak rate=48000" -L "module-remap-source master=mikkaynak.monitor source_name=mikrofon source_properties=device.description=SanalMikrofon"
sleep 1; pactl list short sinks; pactl list short sources; pactl set-default-sink kulaklik; pactl set-default-source mikrofon
mkdir -p /tmp/sanalses; python3 - <<'P'
import numpy as np, wave
SR=48000; t=np.arange(SR*60)/SR
x=sum(np.sin(2*np.pi*b*t+i*1.7) for i,b in enumerate([31,62,125,250,500,1000,2000,4000,8000,16000]))*0.04
w=wave.open('/tmp/sanalses/deneme.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.repeat(x[:,None],2,1)*32767).astype('<i2').tobytes())
P
