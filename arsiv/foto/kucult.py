import onnx, numpy as np
from onnx import numpy_helper, TensorProto
from onnxruntime.quantization import quantize_dynamic, QuantType
m=onnx.load('isnet-general-use.onnx'); print(m.opset_import[0].version,[(i.name,[d.dim_value or d.dim_param for d in i.type.tensor_type.shape.dim]) for i in m.graph.input],len(m.graph.output))
from collections import Counter; print(Counter(n.op_type for n in m.graph.node).most_common(12))
# Yalnızca ilk çıktı gerekli: diğer yan çıkışlar atılır
from onnx.utils import Extractor
inp=m.graph.input[0].name; out=m.graph.output[0].name
e=Extractor(m); s=e.extract_model([inp],[out]); onnx.save(s,'is1.onnx')
# Ağırlıkları kanal başına 8 bit, hesap kayan noktalı kalsın: DequantizeLinear ile (kalite kaybı çok az)
g=s.graph; init={i.name:i for i in g.initializer}; new=[]; nodes=[]
for n in g.node:
    if n.op_type=='Conv':
        w=numpy_helper.to_array(init[n.input[1]]).astype(np.float32)
        if w.size>2000:
            a=np.abs(w).reshape(w.shape[0],-1).max(1); a[a==0]=1; sc=(a/127).astype(np.float32)
            q=np.clip(np.round(w/sc[:,None,None,None]),-127,127).astype(np.int8); nm=n.input[1]
            new+= [numpy_helper.from_array(q,nm+'_q'),numpy_helper.from_array(sc,nm+'_s'),numpy_helper.from_array(np.zeros(len(sc),np.int8),nm+'_z')]
            nodes.append(onnx.helper.make_node('DequantizeLinear',[nm+'_q',nm+'_s',nm+'_z'],[nm+'_d'],axis=0)); n.input[1]=nm+'_d'; init.pop(nm,None)
    nodes.append(n)
used={x for n in nodes for x in n.input}
keep=[i for i in g.initializer if i.name in used]+new
del g.initializer[:]; g.initializer.extend(keep); del g.node[:]; g.node.extend(nodes)
if s.opset_import[0].version<13: s=onnx.version_converter.convert_version(s,13)
onnx.checker.check_model(s); onnx.save(s,'isnet-w8.onnx')
