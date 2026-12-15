Shader "MindDoodlers/StylizedToonURP"
{
    Properties
    {
        [MainTexture] _BaseMap ("Base Map (ASTC)", 2D) = "white" {}
        [MainColor] _BaseColor ("Base Color", Color) = (1, 1, 1, 1)
        _ShadowTint ("Shadow Tint (Violet-Blue / Mood)", Color) = (0.36, 0.39, 0.56, 1)
        _CelThreshold ("Cel Step Threshold", Range(-0.5, 0.5)) = 0.05
        _CelSoftness ("Cel Step Softness", Range(0.005, 0.25)) = 0.04
        _RimColor ("Rim Highlight Color", Color) = (0.75, 0.92, 1.0, 1)
        _RimPower ("Rim Sharpness", Range(1.0, 8.0)) = 3.5
        _RimStrength ("Rim Strength", Range(0.0, 1.5)) = 0.45
        [HDR] _EmissionColor ("Emissive Weak-Point Glow", Color) = (0, 0, 0, 1)
        _OutlineColor ("Ink Outline Color", Color) = (0.11, 0.09, 0.14, 1)
        _OutlineWidth ("Ink Outline Width", Range(0.0, 0.06)) = 0.018
    }

    SubShader
    {
        Tags
        {
            "RenderType" = "Opaque"
            "RenderPipeline" = "UniversalPipeline"
            "Queue" = "Geometry"
        }

        // =========================================================================
        // PASS 1: 2-Band Cel Toon Shading + Baked Lightmap + Single Shadow + Rim
        // =========================================================================
        Pass
        {
            Name "ForwardLit"
            Tags { "LightMode" = "UniversalForward" }
            Cull Back

            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS _MAIN_LIGHT_SHADOWS_CASCADE
            #pragma multi_compile _ LIGHTMAP_ON
            #pragma multi_compile_fog
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Lighting.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                float2 uv : TEXCOORD0;
                float2 lightmapUV : TEXCOORD1;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float2 uv : TEXCOORD0;
                float3 normalWS : TEXCOORD1;
                float3 positionWS : TEXCOORD2;
                float fogFactor : TEXCOORD3;
                DECLARE_LIGHTMAP_OR_SH(lightmapUV, vertexSH, 4);
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            TEXTURE2D(_BaseMap);
            SAMPLER(sampler_BaseMap);

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4 _BaseColor;
                half4 _ShadowTint;
                half _CelThreshold;
                half _CelSoftness;
                half4 _RimColor;
                half _RimPower;
                half _RimStrength;
                half4 _EmissionColor;
                half4 _OutlineColor;
                half _OutlineWidth;
            CBUFFER_END

            Varyings vert(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                UNITY_TRANSFER_INSTANCE_ID(IN, OUT);

                VertexPositionInputs posInputs = GetVertexPositionInputs(IN.positionOS.xyz);
                VertexNormalInputs normInputs = GetVertexNormalInputs(IN.normalOS);

                OUT.positionCS = posInputs.positionCS;
                OUT.positionWS = posInputs.positionWS;
                OUT.normalWS = normInputs.normalWS;
                OUT.uv = TRANSFORM_TEX(IN.uv, _BaseMap);
                OUT.fogFactor = ComputeFogFactor(posInputs.positionCS.z);
                OUTPUT_LIGHTMAP_UV(IN.lightmapUV, unity_LightmapST, OUT.lightmapUV);
                OUTPUT_SH(OUT.normalWS, OUT.vertexSH);
                return OUT;
            }

            half4 frag(Varyings IN) : SV_Target
            {
                UNITY_SETUP_INSTANCE_ID(IN);
                half4 albedo = SAMPLE_TEXTURE2D(_BaseMap, sampler_BaseMap, IN.uv) * _BaseColor;
                half3 normalWS = normalize(IN.normalWS);
                half3 viewDirWS = normalize(GetWorldSpaceViewDir(IN.positionWS));

                float4 shadowCoord = TransformWorldToShadowCoord(IN.positionWS);
                Light mainLight = GetMainLight(shadowCoord);

                half ndotl = dot(normalWS, mainLight.direction);
                half celBand = smoothstep(_CelThreshold - _CelSoftness, _CelThreshold + _CelSoftness, ndotl * mainLight.shadowAttenuation);
                half3 directLit = lerp(_ShadowTint.rgb, mainLight.color, celBand);

                // Baked GI / Lightmap keeps mobile scenes lush with zero extra real-time lights
                half3 bakedGI = SAMPLE_GI(IN.lightmapUV, IN.vertexSH, normalWS);
                half3 litColor = albedo.rgb * (directLit + bakedGI * 0.45);

                // Crisp anime/comic Fresnel rim light
                half rim = pow(saturate(1.0 - saturate(dot(normalWS, viewDirWS))), _RimPower);
                litColor += _RimColor.rgb * (rim * _RimStrength * saturate(celBand + 0.25));

                // Emissive accents (Gravity Core, Boss Weak Points, Relays)
                litColor += _EmissionColor.rgb;
                litColor = MixFog(litColor, IN.fogFactor);

                return half4(litColor, 1.0);
            }
            ENDHLSL
        }

        // =========================================================================
        // PASS 2: Distance-Faded Inverted-Hull Ink Outline (Mobile-Cheap!)
        // =========================================================================
        Pass
        {
            Name "InkOutline"
            Tags { "LightMode" = "SRPDefaultUnlit" }
            Cull Front

            HLSLPROGRAM
            #pragma vertex vertOutline
            #pragma fragment fragOutline
            #pragma multi_compile_fog
            #pragma multi_compile_instancing

            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"

            struct Attributes
            {
                float4 positionOS : POSITION;
                float3 normalOS : NORMAL;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };

            struct Varyings
            {
                float4 positionCS : SV_POSITION;
                float fogFactor : TEXCOORD0;
            };

            CBUFFER_START(UnityPerMaterial)
                float4 _BaseMap_ST;
                half4 _BaseColor;
                half4 _ShadowTint;
                half _CelThreshold;
                half _CelSoftness;
                half4 _RimColor;
                half _RimPower;
                half _RimStrength;
                half4 _EmissionColor;
                half4 _OutlineColor;
                half _OutlineWidth;
            CBUFFER_END

            Varyings vertOutline(Attributes IN)
            {
                Varyings OUT;
                UNITY_SETUP_INSTANCE_ID(IN);
                float3 worldPos = TransformObjectToWorld(IN.positionOS.xyz);
                float camDist = distance(_WorldSpaceCameraPos, worldPos);
                // Fade outline cleanly beyond 32m to prevent distant aliasing
                float distScale = saturate(1.0 - (camDist - 18.0) / 22.0);
                float3 extrudedOS = IN.positionOS.xyz + normalize(IN.normalOS) * (_OutlineWidth * distScale);
                OUT.positionCS = TransformObjectToHClip(extrudedOS);
                OUT.fogFactor = ComputeFogFactor(OUT.positionCS.z);
                return OUT;
            }

            half4 fragOutline(Varyings IN) : SV_Target
            {
                half3 col = MixFog(_OutlineColor.rgb, IN.fogFactor);
                return half4(col, 1.0);
            }
            ENDHLSL
        }

        UsePass "Universal Render Pipeline/Lit/ShadowCaster"
    }
}
