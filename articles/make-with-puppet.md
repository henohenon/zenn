---
title: "Make with Puppetの技術の話詰め合わせ"
emoji: "🍑"
type: "tech"
published: false
published_at: "2025-08-27 15:43"
---

# Make with Puppet
Make with Puppetとは、ハンドトラッキングで人形を操るXRなゲームです。

https://www.youtube.com/watch?v=TyPLJxlXmeI

こんな感じ。
BitSummitGameJamに始まり、Iwaken Lab.の5周年記念イベント、THE インディー展、OcuFes リブート、XR Kaigi2026など様々な場所で展示という形で遊んでもらいました。

## メンバーと役割
チームメンバーは、次の四名です。
ToLpaz ( @T_yao_K )
もふるね ( @mofurune_k )
としめ ( @toshime528 )
へのへのん ( @henohenon_8282 )

自分は技術面を頑張ったのでその辺のことをとにかく書いてみたよって記事になります。

# ラグドール挙動
本ゲームの人形は所謂ラグドール的な挙動を実現しています。

ラグドール挙動が何かというと、こういうふにゃふにゃした動きのことです。
https://www.youtube.com/watch?v=QA2430QCT9I
FPSなどの死亡シーンなんかに使われることもありますね。
https://www.youtube.com/watch?v=u4c5_rsefto

## ラグドール基礎
で、これをどうやって実現するのかというと、全身のパーツにColliderとRigidbodyを張り巡らせるわけです。

![人形の全身に付けたColliderとRigidbody](/images/puppet-ragdoll.png)

ただRigidbodyとColliderだけではバラバラと落ちていくだけですので、

![Jointがなくてバラバラに落ちる人形](/images/puppet-fall.gif)

JointというものでRigidbody同士をくっつけて人の形を保つわけですね。

![Jointありで落ちる人形](/images/puppet-fall-joint.gif)

坂を転がしたりするともっと顕著に差が出ます。

![坂を転がした人形。左がJointなし、右がJointあり](/images/puppet-slope.gif)

なお、Joint自体はバネや振り子、シーソーのような複数の物理を組み合わせて使うようなものに利用されたりします。(Jointではなく独自ロジックで実装したほうが簡単なことも多いですが)
また、Jointには複数種類あり、回転軸や角度制限のあるCharacterJointによって繋がれている形になります。
https://docs.unity3d.com/6000.1/Documentation/Manual/Joints.html

これによって人間の可動範囲でパーツごとに物理的動作をするぐにゃぐにゃ人形ができます。

### Ragdoll Helpter
Ragdoll helperは、Collider+Rigidbody+CharacterJointを1クリックで人型のモデルに適用してくれるアセットです。
初期設定としてこちらを活用しています。
https://assetstore.unity.com/packages/tools/modeling/ragdoll-helper-49288

また、遅ればせながら今回の解説/ゲームにはこちらのモデルを使用させていただいております。大変お世話になっております。ありがとうございます。

https://booth.pm/ja/items/4007364

## Ragdoll応用
ここまではまさにRagdoll(布製のぬいぐるみ人形)的な挙動について説明してきました。

![握られてぐでっとした人形](/images/puppet-grip.png)

ここからは、Ragdoll挙動を制御する話になります。

![糸で決めポーズをとる人形](/images/puppet-string.png)

この制御したRagdoll挙動をプレイヤーに気持ちよく触ってもらうには、
物理演算特有のふにゃふにゃ感/物理オブジェクトへの接触を残しつつ、即座のリアクション/正確な制御感を提供する必要があります。無茶苦茶なことを言わないでほしい。

### TorqueJointServo
仕組み自体はシンプルです。各関節ごとにこのスクリプトがターゲット角度を計算し、そこに向かって力を加えます。(ターゲットの特定などは制御の方で解説します)

![ColliderとRigidbodyに加えて、全身15か所の関節に付けたスクリプト](/images/puppet-servo-add.png)

もうなんのこっちゃですね。

スクリプトはこう。

```cs
// 目標の角度と、今の角度の差
var deltaRotation = desired * Quaternion.Inverse(rb.rotation);
deltaRotation.ToAngleAxis(out var angle, out var axis);
if (angle > 180f) angle -= 360f; // 遠回りさせない

// バネ − ブレーキ
var torque = axis * (angle * Mathf.Deg2Rad * strength) - rb.angularVelocity * damping;
rb.AddTorque(torque, ForceMode.Acceleration);
```

Desiredの中身はこんな感じで、ここに制御が混ざってくる感じです。
```csharp
// 親の骨の向き × 基本姿勢 × 指の曲げ具合
var desired = rb.transform.parent.rotation * target * offset;
```

数学はよくわかりませんね。まぁとにかく頑張りました。

transformの回転なども試したりしたのですが、動きの雰囲気が物理のほうがよかったことと、まぁできるなら物理に回した方が比較的安定するだろうということでこういう形になりました。

#### 難儀
仕組み自体はシンプルですが、まぁそれっぽく動かすのは本当に大変でして。
アクションゲームのプレイヤーの物理挙動ですら苦戦するのに、キャラクタージョイントの値の調整だけでも大変なのに、無数の物理パーツを個別にイイ感じに制御できる必要があるのです。
1関節につきこの数のパラメーターをですよ？(半分以上死にパラーメーターではあるけど)

![前腕に付いているRigidbody、CapsuleCollider、CharacterJointのInspector](/images/puppet-inspector.png)

でも、やりたくってぇ～。ほんとに苦労したし、オミットしてもいいんじゃね？論争も発生したけど、なんとか押し通しました。以下感想です。

```md
# Puppet Physics

## ラグドール思想

念願のやつ。rigidbodyだいぶん嫌いになった。どこかで一度物理エンジン自作したい。
Rigidbody, CharacterJoint(by Unity)>(を自動で作成する)Ragdoll helper, (よしなに動かす)自作クラス群
で構成される。

以下怨嗟集
- isKinematicよさそうだと思ってたら関数がバグる
- rb.rotationがisGravityに負ける。characterjointのgravity ratioみたいな設定マトモに効かない
- characterjoint+box colliderで謎の角度制限をされる
- 震えが止まらない
- 震えが止まらない
- 震えが止まらない
- 角度の設定方法が5種類ぐらいある。どれも安定しない。
```

もうちょっとでかく作るなら実際自作物理も大いにアリだと思います。

### TetherController
さて、これで関節毎の動きはできました。次なる問題は全体の姿勢をどのように担保するかです。今のままではポーズは取れても床の上でもがくことしかできません。まぁ当然ですね。

![床の上でもがく人形](/images/puppet-flail.gif)

このような挙動の場合、頭か腰から強く吊るすような力を加える方法が一般的です。今回も例に漏れず腰から吊るすようにして対応しています。

![頭から吊るす場合と、腰から吊るす場合](/images/puppet-hang.png)

Human Fall Flatのようなタイプのゲームの場合、今接地しているか、コケていないかなどを考慮して正解の吊るす位置を割り出してそこに対する制御みたいなことをする必要があります。大変ですね。

![段差、ジャンプ、転倒。どこに吊るせばいいか分からない](/images/puppet-ground-simple.png)

今回は吊るされてるから接地考えなくてもいい！大変じゃないな！とみせかけて全然そんなことはありません。両手の位置に対する人形の位置を割り出して上げる必要があるんですね。これがむつかしいんだ。

![普通の持ち方、上下にずれた手、横に大きく広げた手、縦に大きく広げた手。人形はどこにいるべき？](/images/puppet-hands.png)

単純な中央+offsetだとこうなるし、

![両手の中央から同じ長さだけ下に人形を置いた場合。上下にずらすと手が人形に当たり、横に広げても高さが変わらない](/images/puppet-hands-mid.png)

左右距離の補正をかけたoffsetとかだとこうなる

![両手の左右の距離だけで下げる量を決めた場合。横に広げると上がるが、縦にずらすと人形が落ちてしまう](/images/puppet-hands-dist.png)

まぁこの辺でもいいんだけどねぇ。こうなってほしいわけだ。

![最終的なロジック。両手を広げるほど、人形が両手の間に引き寄せられる](/images/puppet-hands-final.png)

ということで最終的なターゲット算出ロジックはこちら。左右の距離に応じて0~1~2と変化させる形。

```cs
var anchor = (l + r) / 2;

var weight = Mathf.Clamp01(Vector3.Distance(l, r) / _initDiff / 2);
weight = (1 - weight) * 2; // 広げると0, そのままなら1, くっつけると2

destination = anchor + _initVec * weight;
```

両手の中心に、両手の距離に応じた重みづけをした`initVec`を加算したものを正位置として扱う感じ。

```cs
_initVec = (target.position - l + target.position - r) / 2;
_initDiff = Vector3.Distance(l, r);
```
`init`系は初期の手の位置と人形の位置だと思っといてください。これでシーン上に配置してある距離感で持ち上げられるわけです。

```cs
var diff = destination - targetPos;
var strength = Mathf.Clamp01(diff.magnitude / maxStretch);
target.AddForce(diff.normalized * (maxForce * strength));
var dampFactor = 1f - strength;
target.AddForce(-target.linearVelocity * (damping * dampFactor));
```
`target`は人形。距離に応じて力の強さを変えるなどもしています。

### YawTorqueServo
腰の角度も特別な実装になっています。

```cs
var direction = Quaternion.LookRotation(_tips.L.Center() - _tips.R.Center(), Vector3.up);

// Y軸のみdirectionから取得、X/Z軸はDesiredから取得
var directionEuler = direction.eulerAngles;
var desiredEuler = Desired.eulerAngles;
var desired = Quaternion.Euler(desiredEuler.x, directionEuler.y, desiredEuler.z);

// あとはTorqueJointServoと同じ。
```

Y軸、人形の向く方向は2つの手の向く方向からとり、X/Zは指定角度(常にまっすぐ)。なので腕をクロスさせるとこっちを向いてくれます。

![普通に構えると人形は背中を向け、腕をクロスさせるとこっちを向く](/images/puppet-hands-cross.png)

---

この辺、依存の切り方とか命名がうまくできてなくてうーんとなってる...ぴえん...

# 入力
本ゲームではハンドトラッキング、特に指の曲げ具合を入力として取得/加工し、後工程に渡しています。

![指を曲げると、その指の値が0から1に変わる](/images/puppet-curl.gif)

## XrHandSource
これをどうやって取ってるかというと、ハンドトラッキング中に表示されるこのグレーの手の指関節のオブジェクトをそのまま取っています。

![ハンドトラッキング中に表示されるグレーの手。右手には、取っている15個の関節の位置と向きを重ねてある](/images/puppet-tracked-hand.png)

```cs
var finger = new Transform[5, 3];

finger[0, 0] = bones[(int)OVRSkeleton.BoneId.XRHand_ThumbMetacarpal].Transform;
finger[0, 1] = bones[(int)OVRSkeleton.BoneId.XRHand_ThumbProximal].Transform;
finger[0, 2] = bones[(int)OVRSkeleton.BoneId.XRHand_ThumbDistal].Transform;
finger[1, 0] = bones[(int)OVRSkeleton.BoneId.XRHand_IndexProximal].Transform;
finger[1, 1] = bones[(int)OVRSkeleton.BoneId.XRHand_IndexIntermediate].Transform;
finger[1, 2] = bones[(int)OVRSkeleton.BoneId.XRHand_IndexDistal].Transform;
finger[2, 0] = bones[(int)OVRSkeleton.BoneId.XRHand_MiddleProximal].Transform;
finger[2, 1] = bones[(int)OVRSkeleton.BoneId.XRHand_MiddleIntermediate].Transform;
finger[2, 2] = bones[(int)OVRSkeleton.BoneId.XRHand_MiddleDistal].Transform;
finger[3, 0] = bones[(int)OVRSkeleton.BoneId.XRHand_RingProximal].Transform;
finger[3, 1] = bones[(int)OVRSkeleton.BoneId.XRHand_RingIntermediate].Transform;
finger[3, 2] = bones[(int)OVRSkeleton.BoneId.XRHand_RingDistal].Transform;
finger[4, 0] = bones[(int)OVRSkeleton.BoneId.XRHand_LittleProximal].Transform;
finger[4, 1] = bones[(int)OVRSkeleton.BoneId.XRHand_LittleIntermediate].Transform;
finger[4, 2] = bones[(int)OVRSkeleton.BoneId.XRHand_LittleDistal].Transform;
```
力技ですね。

## HandsInputProcessor
そうやってとったTransform群を、こんな感じで毎フレーム加工して渡していくわけです。
```cs
for (var f = 0; f < FingerCount; f++)
{
    var value = FingerNormalizeAngle(data, (Finger)f); // float
    _controller.Input(new HandInput(types[f], value));
}
```

(`_controller`については制御でしゃべります。)

### FingerNormalizeAngle
加工の中身は単なる曲げではなく色んな曲げ方に対応できるように、ちょっとややっこしい書き方になってます。

![付け根だけ、先の2関節だけ、全部。どの曲げ方でも値は1になる](/images/puppet-bend.gif)

```cs
private static float FingerNormalizeAngle(HandTrackingData hand, Finger finger)
{
    var fi = (int)finger;
    var medial = JointValue(hand, fi, Joint.Medial); // 第二関節、中央
    var distal = JointValue(hand, fi, Joint.Distal); // 第一関節、指先
    // 親指の根元は他の指と動きが違うので、3 関節の平均にする
    if (finger == Finger.Thumb)
    {
        var thumbProximal = JointValue(hand, fi, Joint.Proximal); // 第三関節、付け根(上記条件から親指の)
        return (thumbProximal + medial + distal) / 3f;
    }
    // 付け根だけ曲げる人も先端2関節だけで曲げる人もいるので、大きい方を取る。
    var proximal = ProximalValue(hand, fi); // 第三関節、付け根
    var tip = Mathf.Min(medial + distal, 1f); // 先端2関節の合計、1以下。
    return Mathf.Max(proximal, tip); // 付け根と先端2関節大きい方
}

private static float JointValue(HandTrackingData hand, int fi, Joint joint)
{
    var j = (int)joint;
    return JointNormalizeAngle(hand.finger[fi, j], hand.range[fi, j, 0], hand.range[fi, j, 1]);
}

// 親指以外の4本の付け根は反りやすく、たくさん曲げる人が少ないためよしなに補正する。
private static float ProximalValue(HandTrackingData hand, int fi)
{
    var j = (int)Joint.Proximal;
    var min = Mathf.Max(hand.range[fi, j, 0], ProximalMinAngle);
    var max = Mathf.Lerp(min, hand.range[fi, j, 1], ProximalMaxRate);
    return JointNormalizeAngle(hand.finger[fi, j], min, max);
}

// 角度を、min~~maxの範囲で0~~1に直す。
private static float JointNormalizeAngle(Transform joint, float min, float max)
{
    var angle = joint.localRotation.eulerAngles.x;
    if (angle > 180f) angle -= 360f;

    return Mathf.Clamp01((angle - min) / (max - min));
}
```

ガチゲームならもっとガチガチにしてもいいですが、ハッピーな展示にしたいので、誰でもある程度遊べるように、操作したいとおりに操作できるように、色々試行錯誤しています。

これが正解！とはまだ言い切れない。

# StageCamera
本ゲームには、実際に演じている番組の映像として三人称視点のカメラがあります。
この映像はゲーム中のプレイヤー正面の返しのモニターで見える他、外から見ている人にも見えるようになっています。
![ゲームの中ではプレイヤー正面のモニターに、ゲームの外では見ている人の画面に、同じステージの映像が映る](/images/puppet-stage-overview.png)

カメラ自体はLayerとかRenderTextureを設定してあるシンプルなものです。
![ステージカメラのInspector。ProjectionはOrthographic、Culling MaskはDefaultとOnlyStageCamera、Output TextureはStageCameraTexture](/images/puppet-stage-camera-inspector.png =430x)

一方配信は色々あって、2回別の実装をしています。

## Spout
最初は、Spoutと言うWindows上でリアルタイムなテクスチャのやりとりをしてくれるやつを使いました。
https://github.com/leadedge/Spout2
https://github.com/keijiro/KlakSpout
上のSpout2が本体で、そのUnity版がKlakSpout。Unity内でSpoutSenderコンポーネントでいい感じに出力してあげて、Spout2のreleaseにあるspout-recieber.exeで見る。と言う形式ですね。

spout-recieverの操作感とかが若干特殊なのと、詳しく知らないライブラリだったので若干躊躇いがあったんですが、全然良いライブラリでしたね。ローカル完結でそんな重くなさそうだし、手軽に試せたので割とおすすめできるかもしれん。

## WebSocket
次に現在の手法で、アプリ内でサーバーを立ててそこからWebSocket配信をしています。

```cs
public void Start()
{
    // ポート8080の /ws で待つ。つながったら Serve が呼ばれる
    _listener = new WebSocketListener(_settings.StageStreamPort, "/ws", Serve);
    _listener.Start();
}
```

シーケンス図にしてみるとこんな感じで、ブラウザ側は静的HTML/JSですね。Unityアプリのインパクトはありますが、非常にお手本みたいなWebSocket通信かなと思います。

```mermaid
%%{init: {'sequence': {'mirrorActors': false}}}%%
sequenceDiagram
    box rgba(110,130,255,0.10) Unityアプリ
        participant Lis as WebSocketListener
        participant Srv as StageStreamServer
        participant Ses as StageStreamSession
    end
    box rgba(255,160,50,0.18) ブラウザ
        participant Page as stage.html
    end

    Note over Lis,Page: 起動
    Srv->>Lis: Start()
    Lis->>Lis: TcpListener.Start()
    Note over Lis: 127.0.0.1:8080 で待ち受け

    Note over Lis,Page: 接続
    Page->>Lis: TCP接続
    Page->>+Lis: GET /ws（Upgrade: websocket）
    Lis->>Lis: WebSocketHandshake.TryAccept()
    Lis-->>Page: 101 Switching Protocols
    Lis->>+Srv: Serve(ws)
    Srv->>+Ses: Run()

    Note over Lis,Page: 通信
    par 映像の送信
        Ses-)Page: JPEG（バイナリ）
    and 操作の受信
        Page-)Ses: 操作名（テキスト）
        Ses-)Srv: OnCommand(操作名)
    end

    Note over Lis,Page: 切断
    Page-)Ses: Close
    Ses-->>-Srv: 終了
    Srv-->>-Lis: 終了
    Lis-)-Page: Close
```

でWebSocketにjpegを次のような流れで投げるわけです。

```mermaid
%%{init: {'sequence': {'mirrorActors': false}}}%%
sequenceDiagram
    box rgba(110,130,255,0.10) Unityアプリ
        participant Cam as Stage<br/>Camera
        participant Srv as StageStream<br/>Server
        participant Enc as RenderTexture<br/>JpgEncoder
        participant Feed as FrameFeed
        participant Ses as StageStream<br/>Session
    end
    box rgba(255,160,50,0.18) ブラウザ
        participant Page as stage.html
    end

    par フレームの生成
        loop 1/15秒ごと（接続がある場合）
            Srv->>+Cam: RenderCount
            Cam-->>-Srv: 描画回数
            opt 前回の送信後に描画あり
                Srv-)+Enc: EncodeAsync(Texture)
                Note over Enc: GPUから非同期で読み出し<br/>別スレッドでJPEGに圧縮
                Enc-->>-Srv: JPEG
                Srv->>Feed: Publish(JPEG)
                Note over Feed: 最新フレームを更新
            end
        end
    and フレームの送信（接続ごと）
        loop 接続中
            Ses->>+Feed: WaitNewer(送信済み番号)
            Feed-->>-Ses: 最新フレーム
            Ses-)Page: JPEG（64KBごとに分割）
        end
    end
```
```mermaid
flowchart TD
    subgraph app[Unityアプリ]
        direction TD
        rt["RenderTexture<br/>GPU上の画像"]
        raw["生の画素データ<br/>約4.2MB"]
        jpg["JPEG<br/>約220KB"]
        rt -->|"AsyncGPUReadback<br/>で読み出し"| raw
        raw -->|"別スレッドで<br/>圧縮"| jpg
    end
    subgraph web[ブラウザ]
        direction TD
        blob["JPEG<br/>約220KB"]
        cv["canvas<br/>画面に表示"]
        blob -->|"画像に戻して<br/>描画"| cv
    end
    jpg ==>|"WebSocket<br/>64KBごとに分割"| blob
    style app fill:#6e82ff1a,stroke:#9370db
    style web fill:#ffa0322e,stroke:#9370db
```

# カット制御
# 人形の制御
本ゲームではカットに応じて、様々な姿の人形が登場し、またそれぞれ可動可能範囲や軸が違ったりします。
![カットごとの人形の比較。桃から誕生は両腕が上下、お供探しは左腕が前後、鬼との決戦は右腕が前後に動く。固定の関節は灰色の四角](/images/puppet-preset-compare.png)

これをどうやって管理してるのかというと、

ヒエラルキー構造がこうなっており、それぞれ

なおPresetsはステージ上のオブジェクトにも同様にあてがわれています。

# その他UI・演出
## カンペUI
めくれて指示が出るUI！XRのUI感があって非常に好き。
![カンペがめくれて、ナレーション、お題、成功と切り替わる](/images/puppet-cuecard-flip.gif)

大きく状態は4つ。
![カンペの4つの状態。ナレーション、お題、成功、失敗](/images/puppet-cuecard-states.png)

クラス構成としてはこんな感じで、自称MVPです。(厳密にそうかは自信がない)
```mermaid
classDiagram
  direction TB
  class Flow["InFlow / CutExecutor / OutFlow"]
  class CueCardPresenter {
    +Narration(text)
    +Challenge(texts, duration)
    +Success()
    +Failed()
    +Empty()
    -Apply(model)
  }
  class CueCardModel {
    +state : CueCardState
    +lang : LanguageType
    +narration : LangText
    +challenge : ChallengeTexts
    +ChangeState(state) CueCardModel
  }
  class CueCardView {
    +TurnOver()
    +HideAll()
    +ShowNarration()
    +ShowTitle()
    +ShowSuccess()
    +ShowFailed()
  }
  class CueCardState {
    <<enumeration>>
    None
    Narration
    Challenge
    Success
    Failed
  }
  Flow --> CueCardPresenter : 指示を出す
  CueCardPresenter --> CueCardModel : 状態を変える
  CueCardPresenter --> CueCardView : めくって表示する
  CueCardModel --> CueCardState
```
ViewがUnityレイヤーのラップとしてUIインターフェースとしての提供。
```cs

public class CueCardView : MonoBehaviour
{
    [SerializeField] private TMP_Text narration;
    [SerializeField] private TMP_Text title;
    [SerializeField] private TMP_Text subTitle;
    [SerializeField] private Slider timer;
    [SerializeField] private GameObject success;
    [SerializeField] private GameObject failed;

    private MotionHandle _timerHandle;

    public void SetNarration(string value)
    {
        narration.text = value;
    }

    public void SetTitle(string value)
    {
        title.text = value;
    }
    
    // ...

    public void RunTimer(float duration)
    {
        _timerHandle.TryCancel();
        _timerHandle = LMotion.Create(1f, 0f, duration).Bind(timer, (x, slider) => slider.value = x);
    }

    public void HideAll()
    {
        HideTimer();
        HideTitle();
        HideSubTitle();
        HideSuccess();
        HideFailed();
        HideNarration();
    }

    public void ShowTimer()
    {
        timer.gameObject.SetActive(true);
    }

    private void HideTimer()
    {
        timer.gameObject.SetActive(false);
    }

    // ...
    
    private void OnDestroy()
    {
        _timerHandle.TryCancel();
    }
}
```

CueCardModelはstructで純粋な状態のみを持つ。
```cs
public readonly struct CueCardModel
{
    public readonly CueCardState state;
    public readonly LangText narration;
    public readonly ChallengeTexts challenge;
    public readonly bool challengeShowTimer;
    public readonly LanguageType lang;

    public CueCardModel(CueCardState state, LangText narration, ChallengeTexts challenge, bool challengeShowTimer, LanguageType lang)
    {
        this.state = state;
        this.narration = narration;
        this.challenge = challenge;
        this.challengeShowTimer = challengeShowTimer;
        this.lang = lang;
    }

    public CueCardModel ChangeState(CueCardState value)
    {
        return new CueCardModel(value, narration, challenge, challengeShowTimer, lang);
    }
    public CueCardModel ChangeNarration(LangText value)
    {
        return new CueCardModel(state, value, challenge, challengeShowTimer, lang);
    }

    // ...
}
```

あとの接続はPresenterが全部よしなにする。常に状態に合わせて全ての再表示するような形になってるのが特徴かな。

```cs
public void Narration(LangText text)
{
    Apply(_model.ChangeNarration(text).ChangeState(CueCardState.Narration));
}

// ...

private void Apply(CueCardModel model)
{
    _view.HideAll();

    switch (model.state)
    {
        case CueCardState.None:
            break;
        case CueCardState.Narration:
            _view.SetNarration(model.narration.Get(model.lang));
            _view.ShowNarration();
            break;
        case CueCardState.Challenge:
            _view.SetTitle(model.challenge.title.Get(model.lang));
            _view.SetSubTitle(model.challenge.subTitle.Get(model.lang));
            _view.ShowTitle();
            _view.ShowSubTitle();
            if (model.challengeShowTimer) _view.ShowTimer();
            break;
        case CueCardState.Success:
            _view.ShowSuccess();
            break;
        case CueCardState.Failed:
            _view.ShowFailed();
            break;
        default:
            throw new ArgumentOutOfRangeException();
    }
}
```
ちょっと過剰な気もするけど、役割分けが明確だし安定していて、非常に扱いやすかった。


## 指ぬき
ゲームのコア、ポーズに対するインタラクションなのでそこそこ作りこんでいたり
![指ぬきの4つの状態。使わない、曲げて、伸ばして、成功](/images/puppet-thimble-states.png)

![値が0から1に近づくと、指ぬきの色が赤から緑に変わる](/images/puppet-thimble-gradient.gif)

頑張ってるが、逆に指を見るゲームになってしまうとかがあったりして、悩ましい。


## 糸
![糸の3つの状態。接続中、使う、使わない](/images/puppet-wire-states.png)

![指先から糸が伸びて、人形につながる](/images/puppet-wire-connect.gif)



# 全体制御
まず、ゲーム全体の流れがこんな感じ。

```mermaid
flowchart LR
  Start([起動]) --> Tutorial[チュートリアル]
  Tutorial --> Cut[カットを演じる]
  Cut --> More{次のカットは？}
  More -->|ある| Cut
  More -->|ない| Ending([エンディング])
```

これを動かしているクラスたちがこう。

```mermaid
classDiagram
  class GameFlow { +Run() UniTask }
  class InFlow { +Run() UniTask }
  class CutsFlow { +Run() UniTask }
  class OutFlow { +Run() UniTask }
  class CutExecutorBase {
    <<abstract>>
    +Exec() UniTask~bool~
  }
  GameFlow --> InFlow : チュートリアル
  GameFlow --> CutsFlow : カット
  GameFlow --> OutFlow : エンディング
  CutsFlow --> "5" CutExecutorBase : 順番に実行
```

コードはこう。マジでこのまま。

```cs
// GameFlow.cs
private async UniTaskVoid Loop(CancellationToken token)
{
    _looping = true;
    using var linkedCts = // 略
    // チュートリアル
    _audio.PlayOpBgm();
    await _in.Run(linkedCts.Token);
    // カット
    _audio.PlayPlayingBgm();
    await _cuts.Run(linkedCts.Token);
    // エンディング
    _audio.PlayEdBgm();
    _audio.PlayEndSound();
    await _out.Run(linkedCts.Token);
}

// CutsFlow.cs
public async UniTask Run(CancellationToken token)
{
    using var linkedCts =　// 略
    _audio.PlayPlayingBgm();
    foreach (var e in _executors)
    {
        await ExecCut(e, linkedCts.Token);
    }
}
```
UniTaskってすごいすぎる。シンプルですね～。

---

`_audio.PlayPlayingBgm();`が二か所ある～...音系の制御、悩んだけどうまくまとまってないんだよな。

## InFlow
```mermaid
flowchart TD
  Start([開始]) --> Connect[[手と人形を糸でつなぐ<br>（右の図へ）]]
  Connect --> Move[人形が動く]
  Move --> Clapper[カチンコに触る]
  Clapper --> Hello[あいさつ]
  Hello --> Pose[お題のポーズを3秒キープ]
  Pose --> More{次のお題は？}
  More -->|ある| Pose
  More -->|ない| Cuts([カットへ])

  Sub([手と人形を糸でつなぐ]) --> Hands[両手を定位置に置く]
  Hands --> Thread[指ぬきがはまり、<br>糸が伸びる]
  Thread --> Keep{1.5秒<br>置いたまま？}
  Keep -->|離れた| Hands
  Keep -->|そのまま| Done([つながった])

  classDef link fill:#5932FF,stroke:#5932FF,color:#fff
  class Connect,Sub link
```

ここら辺にとにかく詰め込む構成としているので、なんというかすごくやかましい。

```cs
public async UniTask Run(CancellationToken token)
{
    using var linkedCts = // 略
    _startButton.Hide();
    _ending.Hide();
    _recorder.Clear();
    _stage.ClearPresets();
    _wire.SetAllEnergy(0.5f);
    _effect.InAnimate();
    _puppet.SetAnimate(false);
    _cueCard.Empty();
    
    await _startHandsFlow.Run(linkedCts.Token);
    
    _effect.Animate();
    _puppet.TetherController.SetUp();
    _stage.ApplyInputs(HandInputTypes.All);
    _stage.ThimblesAsSuccess();
    _puppet.SetAnimate(true);
    
    await UniTask.WaitForSeconds(_settings.ButtonDuration, cancellationToken: linkedCts.Token);
    _startButton.Activate();
    //　...
}
```

ここんとこを奇麗にしようと思ったらそれこそmrubyとかluaのスクリプト言語記述にするとか、がっつり仕様策定してプロパティで観れるけど、出来るのはコレっ！って指定する感じなんかなぁ。ソフトウェアのあるべき姿で別にそこまで悪くもないけど、バグらせやすい箇所だしエンジニア依存が激しく、そこは難しいな～と思う。

自分は極力参照や役割を下へ下へと切ってゆき、最上位から1, 2段落ちたあたりのスクリプトで柔軟かつ完全に制御を取り仕切る。という考え方がどうやら根底にあるらしい。

ただそこにInputの最適化やゲームループとデバックループのランタイムみたいな話が生えてきて、そこの関係性をどう取り仕切るかがまだうまくできてない感じだなぁ。そもそも想定を切り切れていない/把握しきれない。

## CutsFlow
```mermaid
flowchart TD
  Start([開始]) --> Cut[[カットを演じる<br>（右の図へ）]]
  Cut --> More{次のカットは？}
  More -->|ある| Cut
  More -->|ない| Ending([エンディングへ])

  Sub([カットを演じる]) --> Show[お題と舞台を出す]
  Show --> Pose[ポーズをとる<br>（制限時間あり）]
  Pose --> Save[ハイライトを残す]
  Save --> Judge{お題クリア？}
  Judge -->|できた| Success[成功！]
  Judge -->|できなかった| Failed[失敗...]
  Success --> Done([次へ])
  Failed --> Done

  classDef link fill:#5932FF,stroke:#5932FF,color:#fff
  class Cut,Sub link
```

## OutFlow
```mermaid
flowchart LR
  Start([開始]) --> Clear[カンペを<br>空にする]
  Clear --> Play[全カットの<br>ハイライトを流す]
  Play --> Mark[ステージの映像に<br>「終」を重ねる]
  Mark --> End([おしまい])
```

## XrInitFlow
誰だお前は！と言うところですが、実は前述のフローの手前に、XRの起動とハンドトラッキングの手を取得するためのフローが存在します。

```mermaid
classDiagram
  class GameFlow { +Run() UniTask }
  class XrInitFlow { +Run() UniTask }
  class InFlow { +Run() UniTask }
  class CutsFlow { +Run() UniTask }
  class OutFlow { +Run() UniTask }
  class CutExecutorBase {
    <<abstract>>
    +Exec() UniTask~bool~
  }
  GameFlow --> XrInitFlow : 最初に1回だけ
  GameFlow --> InFlow : チュートリアル
  GameFlow --> CutsFlow : カット
  GameFlow --> OutFlow : エンディング
  CutsFlow --> "5" CutExecutorBase : 順番に実行
  style XrInitFlow fill:#5932FF,stroke:#5932FF,color:#fff
```

コードとしては、前述のFlow群がLoopに包まれていて、それを発火するのはRunになってる。と言う構造ですね。`_init`が`XrInitFlow`。

```cs
public async UniTask Run(CancellationToken token)
{
    using var linkedCts = // 略
    await _init.Run(linkedCts.Token);
    _input.ResetController(this);
    Loop(linkedCts.Token).Forget();
}

private async UniTaskVoid Loop(CancellationToken token)
{
    _looping = true;
    using var linkedCts = // 略
    _audio.PlayOpBgm();
    await _in.Run(linkedCts.Token);
    // ...
}
```

### Loop()
このゲームのゲームループは、エンディングまでいったら終了で、Rボタンでシーンリロードと言う構成です。同一シーンによる自動ループなどは存在しません。

```mermaid
flowchart LR
  Load([シーン読み込み]) --> Init[XrInitFlow]
  subgraph Loop["Loop()：1回しか回らない"]
    direction LR
    In[InFlow] --> Cuts[CutsFlow] --> Out[OutFlow]
  end
  Init --> In
  Out --> Stop([終了<br>そのまま止まる])
  Stop -.->|Rボタンで<br>シーンリロード| Load
  Out x-.-x|自動では<br>戻らない| In
```

にもかかわらず`Loop()`や`_looping`があるのか。これは単純にやれたらやりたいなーやれたらやるか〜〜と言う浅い考えでウジウジ作ってたからですね〜。やるならやるで覚悟決めて作りきる、やらないならやらないでシンプルにまとめる。の方が良かったです。中途半端ダメ絶対。めっちゃ良くない。

#### Q. そもそもシーンリロードじゃダメなんですか？
A. シーンロードにはスパイクが発生する→エンジニアのロマンが詰まっている

とはいえいいことばかりではなくて、シーンリロードによるオブジェクト類の強引な初期化が手動リロードにはありません。シーンリロードの方が絶対確実だしシンプルなのだな。
途中から同一シーンループを追加するコストは非常に重くのしかかるし、人形がゲームが終わったら倒れ込んで、次のプレイヤーで倒れた人形が再び立ち上がる〜と言う構造が非常に美しく...！みたいなことをしてたらこうなってしまった。次は明確に作ります。

### NonXrMode
前回、[SketchKnights](https://note.com/mofurune/n/ncc7e92b1cd70)の時にXRシミュレーターが動かない、起動が遅いなど色々辛みを感じていたこと、ハンドトラッキングの操作性があまりよくないことから、今回はNonXrModeを実装しました。

#### XrProvider
次のような感じですね。
```cs
public class XrProvider: MonoBehaviour{
    
    [SerializeField] private bool isXr;
    
    [SerializeField] private XrHandSource xrLeftHand;
    [SerializeField] private XrHandSource xrRightHand;
    [SerializeField] private NonXrHrtSorce nonXrLeftHand;
    [SerializeField] private NonXrHrtSorce nonXrRightHand;

    public async UniTask<(HandTrackingData left, HandTrackingData right)> GetHands()
    {
#if !UNITY_EDITOR
        isXr = true;
#endif
        if (isXr)
        {
            await XRGeneralSettings.Instance.Manager.InitializeLoader();
            XRGeneralSettings.Instance.Manager.StartSubsystems();
        }

        IRawTransformsSource leftHand = isXr ? xrLeftHand : nonXrLeftHand;
        IRawTransformsSource rightHand = isXr ? xrRightHand : nonXrRightHand;
        return await UniTask.WhenAll(leftHand.Get(), rightHand.Get());
    }
}
```

なんかAIと相談して設定をこねくり回していたらXRの手動起動に成功しました。これで通常のエディタだけでハンドトラッキングの開発ができるわけですね。

---

今思うとココこそVContainerの依存解決すべきだろ感がすごいんですが、XrProviderを独立させて作って満足しちゃってますね。まぁ比較的使いまわしができそうなのはいいけど。

#### 手動起動

1. `Project Settings > XR Plug-in Management>💻>Initialize XR on Startup`をオフに。

![XR Plug-in ManagementのPC側で、Initialize XR on Startupのチェックを外した状態](/images/puppet-xr-setting.png)

2. 以下を実行
```cs
await XRGeneralSettings.Instance.Manager.InitializeLoader(); // XRの準備
XRGeneralSettings.Instance.Manager.StartSubsystems(); // 動かし始める```

## NonXrHandSource
XRが起動しない場合、ハンドシミュレーター用の手がないので、何にも動かせません。それの対策として自前で手のオブジェクトを用意、そのモデルから取るようにしました。

```cs
[SerializeField] private Transform[] thumb;
[SerializeField] private Transform[] index;
[SerializeField] private Transform[] middle;
[SerializeField] private Transform[] ring;
[SerializeField] private Transform[] little;

var finger = new Transform[5, 3]
{
    { thumb[0],  thumb[1],  thumb[2] },
    { index[0],  index[1],  index[2] },
    { middle[0], middle[1], middle[2] },
    { ring[0],   ring[1],   ring[2] },
    { little[0], little[1], little[2] },
};
```
![NonXrHandSourceのInspector。指ごとに関節のTransformを並べている](/images/puppet-nonxr-inspector.png =430x)

こちらもパワーを感じますね。テストしやすいように同じ値が入れてあったりします。

### IRawTransformsSource

XrHandSourceとは次のようなInterfaceで共通化されています。

```cs
public interface IRawTransformsSource
{
    public UniTask<HandTrackingData> Get();
}

[Serializable]
public class HandTrackingData
{
    public readonly Transform[,] finger; // [Finger, Joint]
    public readonly float[,,] range; // [Finger, Joint, Min/Max]
    // 他にもパラメーターはあるよ

    public HandTrackingData(Transform[,] finger, float[,,] range)
    {
        this.finger = finger;
        this.range = range;
        // ...
    }
}
```

# 表示制御

# 開発用機能

# Tools
## Build.ps1
batchモードでビルドするスクリプト。めっちゃ手動だが、CDが可能になった。

## Bundle
展示用のい感じに


# モデル

![素体から完成までの移り変わり](/images/puppet-model-history.png)

![手袋の移り変わりと、それぞれへの感想](/images/puppet-model-glove.png)

![Tシャツの移り変わり](/images/puppet-model-shirt.png)

![わきにできたこぶとへこみ](/images/puppet-model-tankobu.png)

# 最適化
# 運用ツール



---

なんというか、今見ると全体的に実装雑で苦しい...ぴえん。
まぁ何はともあれ、これでデジタル人形操りの完成っちゅーわけやな。
