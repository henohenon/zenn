---
title: "Make with Puppetの技術の話詰め合わせ"
emoji: "🍑"
type: "tech"
topics: ["unity", "xr", "metaquest"]
published: true
---

はじめまして、へのへのんと申します。
本記事では、チームで制作したゲーム「Make with Puppet」の技術的な話を紹介します。少々長くなってしまったので、気になるところだけでもつまみ食いしていってもらえたら幸いです。

なお、こちらの記事は、Iwaken Lab. Advent Calendar 2026の17日目の記事になります。
色んなメンバーの楽しい記事がたくさんありますので、もしお時間ありましたらほかの記事も覗いてみてください。
https://qiita.com/advent-calendar/2026/iwakenlab


# Make with Puppet
Make with Puppetとは、ハンドトラッキングで人形を操るXRなゲームです。

https://www.youtube.com/watch?v=TyPLJxlXmeI

こんな感じ。
BitSummitGameJamに始まり、Iwaken Lab.の5周年記念イベント、THE インディー展、OcuFes リブート、XR Kaigi2026など様々な場所で展示という形で遊んでもらいました。

## メンバーと役割
チームメンバーは、次の四名です。
ToLpaz ( [@T_yao_K](https://x.com/T_yao_K) )
もふるね ( [@mofurune_k](https://x.com/mofurune_k) )
としめ ( [@toshime528](https://x.com/toshime528) )
へのへのん ( [@henohenon_8282](https://x.com/henohenon_8282) )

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
*力技だなぁ*

ただRigidbodyとColliderだけではバラバラと落ちていくだけですので、

![Jointがなくてバラバラに落ちる人形](/images/puppet-fall.gif)
*transformと親子で繋がってるので、Rigidbodyを付けたら独立して動き出すわけです*

JointというものでRigidbody同士をくっつけて人の形を保つわけですね。

![Jointありで落ちる人形](/images/puppet-fall-joint.gif)

![坂を転がした人形。左がJointなし、右がJointあり](/images/puppet-slope.gif)
*坂を転がしたりするともっと顕著に差が出ます*

Jointは本来シーソーやふりこなど、物理的なオブジェクトを接続する全般ためのもので、いくつか種類が存在します。
今回は中でも角度の制限やなどがあるCharacterJointを使用しています。
https://docs.unity3d.com/6000.1/Documentation/Manual/class-CharacterJoint.html

これによって人間の可動範囲でパーツごとに物理的動作をするぐにゃぐにゃ人形ができます。

### Ragdoll Helpter
Ragdoll helperは、Collider+Rigidbody+CharacterJointを1クリックで人型のモデルに適用してくれるアセットです。
初期設定のためにこちらを使用させてもらいました。
https://assetstore.unity.com/packages/tools/modeling/ragdoll-helper-49288

また、遅ればせながら今回の解説/ゲームにはこちらのモデルを使用させていただいております。大変お世話になっております。ありがとうございます。

https://booth.pm/ja/items/4007364

## Ragdoll応用
ここまではまさにRagdoll(布製のぬいぐるみ人形)的な挙動について説明してきました。

![握られてぐでっとした人形](/images/puppet-grip.png)
*ぐにゃーん*

ここからは、Ragdoll挙動を制御する話になります。

![糸で決めポーズをとる人形](/images/puppet-string.png)
*しゅわっち*

この制御したRagdoll挙動をプレイヤーに気持ちよく触ってもらうには、
物理演算特有のふにゃふにゃ感/物理オブジェクトへの接触を残しつつ、即座のリアクション/正確な制御感を提供する必要があります。

![宇宙ネコ](/images/space-cat.jpg =500x)
*無茶を言わないでほしい*

### TorqueJointServo
仕組み自体はシンプルです。各関節ごとにコンポーネントを取り付け、それぞれが独立して目標角度を計算し、力を加えるわけです。

![ColliderとRigidbodyに加えて、全身15か所の関節に付けたスクリプト](/images/puppet-servo-add.png)
*もう何が何やらですねぇ*

スクリプトがこう。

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

数学が難しいですね。AIさんにお助け願いながら、まぁとにかく頑張りました。

#### 難儀
仕組み自体はシンプルですが、まぁそれっぽく動かすのは本当に大変でして。
アクションゲームのプレイヤーの物理挙動ですら苦戦するのに、キャラクタージョイントの値の調整だけでも大変なのに、無数の物理パーツを個別にイイ感じに制御できる必要があるのです。
1関節につきこの数のパラメーターをですよ？

![前腕に付いているRigidbody、CapsuleCollider、CharacterJointのInspector](/images/puppet-inspector.png)
*半分以上死にパラーメーターではあるけど*

めちゃめちゃ苦戦して、オミットしてもいいんじゃね？論争も発生しました。でも、やりたくってぇ～。
なんとかなってくれました。ありがとう。

:::details 残ってたDocs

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
:::

#### (details vs transform)
transformの回転なども試したのですが、やっぱり動きの雰囲気が物理のほうがよかったこと。まぁできるなら物理に回した方が安定するだろうということで最終的にこういう形に落ち着いています。

### TetherController
さて、これで関節毎の動きはできました。次なる問題は全体の姿勢をどのように担保するかです。今のままでは関節しか動かせないので床の上でもがくことしかできません。

![床の上でもがく人形](/images/puppet-flail.gif)
*二足歩行ってすげぇええ*

[QWOP](https://foddy.net/legacy/Athletics.html)のように物理シミュレーションの側面が強い場合ならこれでもよいのですが、ゲームとして操作性は保ちたい場合。
次のように頭か腰から強く吊るすような力を加える方法が一般的です。
![頭から吊るす場合と、腰から吊るす場合](/images/puppet-hang.png)

今回も例に漏れず腰から吊るすようにして対応しています。

ただこれも単純ではなく、Human Fall Flatを例に考えると、今接地しているか、コケていないかなどを考慮して正解の腰位置を割り出してそこに対して吊るす。みたいなことを考えてあげる必要があります。大変ですね。

![段差、ジャンプ、転倒。どこに吊るせばいいか分からない](/images/puppet-ground-simple.png)
*いろんな状態を考慮してあげる必要がある*

今回は吊るされてるから接地考えなくてもいい！大変じゃないな！とみせかけて全然そんなことはありません。両手の位置に対する人形の位置を割り出して上げる必要があるんですね。これがむつかしいんだ。

![普通の持ち方、横に大きく開いた手、縦に大きく開いた手、縦横に大きく開いた手。人形はどこにいるべき？](/images/puppet-hands.png)
*いろんな状態を考慮してあげる必要がある;;*

単純な中央+offsetだとこうなるし、

![両手の中央から同じ長さだけ下に人形を置いた場合。手を大きく開いても人形の下がる量が変わらず、縦に開くと手が人形に当たる](/images/puppet-hands-mid.gif)

左右距離の補正をかけたoffsetとかだとこうなる

![両手の左右の距離だけで下げる量を決めた場合。横に開くと上がるが、縦に開くと人形が落ちてしまう](/images/puppet-hands-dist.gif)

こうなってほしいわけです。

![最終的なロジック。両手を広げるほど、人形が両手の間に引き寄せられる](/images/puppet-hands-final.gif)
*伝われぇ(切実*

ということで最終的なターゲット算出ロジックはこちら。左右の距離に応じて0~1~2と変化させる形。

![両手をいろいろ動かした様子。両手の距離に応じてweightが2から0に変わり、人形の位置が決まる](/images/puppet-weight.gif)

:::details スクリプト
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

:::

### YawTorqueServo
腰は、角度もちょっと特別な実装になっています。

Y軸、人形の向く方向は2つの手の向く方向からとり、X/Zは指定角度(常にまっすぐ)。なので腕をクロスさせるとこっちを向いてくれます。

![Y軸の向きは両手の向きに合わせて回り、X軸とZ軸は固定。腕をクロスさせると人形がこっちを向く](/images/puppet-hands-cross.gif)

:::details スクリプト
```cs
var direction = Quaternion.LookRotation(_tips.L.Center() - _tips.R.Center(), Vector3.up);

// Y軸のみdirectionから取得、X/Z軸はDesiredから取得
var directionEuler = direction.eulerAngles;
var desiredEuler = Desired.eulerAngles;
var desired = Quaternion.Euler(desiredEuler.x, directionEuler.y, desiredEuler.z);

// あとはTorqueJointServoと同じ。
```
:::

<!-- --- -->

<!--この辺、依存の切り方とか命名がうまくできてなくてうーんとなってる...ぴえん...-->

# 入力
本ゲームではハンドトラッキング、特に指の曲げ具合を入力として使用します。

![指を曲げると、その指の値が0から1に変わる](/images/puppet-curl.gif)

## XrHandSource
これをどうやって取ってるかというと、ハンドトラッキング中に表示されるこのグレーの手の各関節位置をそのまま取っています。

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
圧倒的な力技ですね。

## HandsInputProcessor
そうやってとったTransform群を、こんな感じで毎フレーム加工して渡していくわけです。
```cs
private IHandController _controller;

public void Tick(){
    for (var f = 0; f < FingerCount; f++)
    {
        var value = FingerNormalizeAngle(data, (Finger)f); // float
        _controller.Input(new HandInput(types[f], value));
    }
}
```
## IHandController
入力はこのInterfaceを介して渡します。

```cs
public interface IHandController
{
    void Input(HandInput input);
}
```

HandsInputProcessorに次の関数があり、これでとっかえひっかえも可能というわけですね。
```cs
public void ResetController(IHandController controller)
{
    _controller = controller;
}
```

で登録した子から同じInterfaceを介して末端まで伝達していくと。

```mermaid
classDiagram
  class HandsInputProcessor { +Tick() }
  class GameFlow { +Input(HandInput) }
  class InFlow { +Input(HandInput) }
  class CutsFlow { +Input(HandInput) }
  class CutExecutor {
    +Input(HandInput)
  }
  class Judge {
    +Input(HandInput)
  }
  class PuppetController { +Input(HandInput) }
  class ServoController { +Input(HandInput) }

  HandsInputProcessor --> GameFlow : 毎フレーム、全部の指
  GameFlow --> InFlow : チュートリアル制御
  GameFlow --> CutsFlow : カット制御
  GameFlow --> PuppetController : 人形
  InFlow --> Judge : 判定
  CutsFlow --> CutExecutor : 各カット
  CutExecutor --> Judge : 判定
  CutExecutor --> PuppetController : 人形
  PuppetController --> ServoController : 各関節の動き
```
(唐突なクラス図(雰囲気だけ感じてくだされば幸い))

:::details Why not MessagePipe
(別にMessagePipeでなくてもよいんですが、)何らかのGlobalなMessageBrocker、或いは末端にHandsInputProcesserをDIしてそこから購買する形。にすれば、次のようにこのバケツリレーを回避することができます。

```mermaid
classDiagram
  class HandsInputProcessor { +Tick() }
  class MessageBroker {
    +Publish(HandInput)
    +Subscribe()
  }
  class Judge { -OnInput(HandInput) }
  class ServoController { -OnInput(HandInput) }

  HandsInputProcessor --> MessageBroker : 毎フレーム、全部の指
  MessageBroker <-- Judge : お題の間だけ購読
  MessageBroker <-- ServoController : ずっと購読
```

バケツリレーとしたのは
- Globalなアクセスを許すと制御の流れが曖昧になり、安定性が減ること
- 機能として必要十分で、一回貫通させたら安定して動いてくれることが見込めたこと

からで、純粋なC#なのは、
- struct+関数=実行時最速
- 必要十分に足りている
- 購買管理がそこまで頻繁でなく、生かしきれない

だと考えたからですね。

---

#### Q. どうだった？
A. 失敗だったと思います！！！

想定よりも入力の対象と、バケツリレーの経路となるマネージャー群の変更が多く、そこの依存解決がほんとにめんどくさかった！！！！マジ陰鬱としながら毎回書き直ししてた。あとは結局フィルタリングとか購買管理とか自前実装してしまっていた側面もあって。
購買管理は確かに頻繁ではないが動的ではあるし、多少過剰は認識しつつ、柔軟性と扱いやすさをから、MessagePipe採用あたりが幸せだったのかな～と思います。

この規模/速度感なら多少の安定性を売る方が安い。多分。。

<!-- --- -->

<!--採用理由、甘かったというか実装してるときに楽しくなっちゃったのもあるのよね。-->
<!--まぁ楽しくない実装って辛いからね...しょうがないよ...という気持ちもありつつ、大体の負債はこのエゴが招いているので何とも言えない。-->

:::

## FingerNormalizeAngle
加工の中身は単なる曲げではなく色んな曲げ方に対応できるように、ちょっとややっこしい入力の加工をしていたりします。

![付け根だけ、先の2関節だけ、全部。どの曲げ方でも値は1になる](/images/puppet-bend.gif)

ガチゲームならもっとガチガチにしてもいいですが、ハッピーな展示にしたいので、誰でもある程度遊べるように、操作したいとおりに操作できるように、色々試行錯誤しています。

:::details スクリプト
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
:::

もうちょっと改善の余地ある気もする。

# その他演出
## Stage
場面に応じて、キャラ+背景が展開されます。

![カットごとに背景が切り替わり、割りばしに付いたキャラがステージの下から出てくる様子](/images/puppet-stage-props.gif)

これは、PresetsControllerというモノを使って管理しています。

:::details PresetsController
一応実装
```cs
[Serializable]
public class PresetsController<T> where T: Enum
{
    [SerializeField]
    private SerializedDictionary<T, GameObject[]> values;
    public IReadOnlyDictionary<T, GameObject[]> Values => values;

    public void Clear()
    {
        foreach (var os in values.Values)
        {
            foreach (var o in os)
            {
                o.SetActive(false);
            }
        }
    }

    public void Add(T type)
    {
        if(!HasType(type)) return;
        foreach (var o in values[type])
        {
            o.SetActive(true);
        }
    }

    public void Remove(T type)
    {
        if(!HasType(type)) return;
        foreach (var o in values[type])
        {
            o.SetActive(false);
        }
    }

    private bool HasType(T type) { /* 略 */　}

    public void Reset(T[] types)
    {
        Clear();
        
        if (types == null || types.Length == 0) return;

        var typeSet = new HashSet<T>(types);
        foreach (var (t, os) in values)
        {
            if (!typeSet.Contains(t)) continue;
            foreach (var o in os)
            {
                o.SetActive(true);
            }
        }
    }

    public void Reset(T type)
    {
        Reset(new[] { type });
    }
}
```

Serializableを付けてるので、こうするとどこでも使える。

```cs
[SerializeField]
private PresetsController<CutType> _stagePresets;
public PresetsController<CutType> StagePresets => _stagePresets;
```

---

ちなみにSerializedDictionalyの標準実装なんてなかったので、こちらの記事のものを使わせてもらっております。
https://qiita.com/kat_out/items/98420ae6dcdfee58dd07
なお3年前の記事なので、もしかしたら最適ではない部分などもあるかもです。

ついに6.3では公式サポートされるらしいです。嬉しいですね。
https://zenn.dev/monry/articles/20260616-unity66-serializable-dictionary
:::

![ステージのPresetsのインスペクター。カットごとに、出すオブジェクトが1つずつ登録されている](/images/puppet-stage-presets-inspector.png =400x)

![ステージのヒエラルキー。カットごとに背景の親とキャラの親が並ぶ。お供探しの背景と犬、猿、キジだけがオンになっている](/images/puppet-stage-hierarchy.png =300x)

Enumに応じてオブジェクト群を設定し、それを外部からよしなに切り替えてもらうわけです。

---

(Serializable、使ってて楽しいのですが、稀によく挙動信用できなくなるので、今はJSONのほうがおすすめだったりします。)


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
:::details CueCardView.cs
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
:::

CueCardModelはstructで純粋な状態のみを持つ。
:::details CueCardModel.cs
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
:::

あとの接続はPresenterが全部よしなにする。常に状態に合わせて全ての再表示するような形になってるのが特徴かな。

:::details CueCardPresenter.cs（抜粋）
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
:::
ちょっと過剰な気もするけど、役割分けが明確だし安定していて、非常に扱いやすかったです。

# 全体の制御
まず、ゲーム全体の流れがこんな感じ。

```mermaid
flowchart TB
  subgraph Main["ゲーム全体"]
    direction LR
    Start([起動]) --> A[[チュートリアル]]
    A --> B[[カット]]
    B --> C[[エンディング]]
    C --> End([おしまい])
  end
  Main -.-> In & Cuts & Out

  subgraph In["チュートリアル"]
    direction TB
    I0([開始]) --> I1[[接続チュートリアル]]
    I1 --> Task
    subgraph Task["お題チュートリアル"]
      I4[お題を出す] --> I5[ポーズを3秒キープ]
      I5 --> I6{次の<br>お題は？}
      I6 -->|ある| I4
    end
    I6 -->|ない| I7([カットへ])
  end
  subgraph Cuts["カット"]
    direction TB
    C0([開始]) --> C1[[カットを演じる]]
    C1 --> C2{次の<br>カットは？}
    C2 -->|ある| C1
    C2 -->|ない| C3([エンディングへ])
  end
  subgraph Out["エンディング"]
    direction TB
    O0([開始]) --> O1[全カットの<br>ハイライトを流す] --> O2[ステージの映像に<br>「終」を重ねる]
    O2 --> O3([おしまい])
  end

  classDef frame fill:none,stroke:#999
  class Main,In,Cuts,Out,Task frame
```

これを動かしているクラスたちがこう。

```mermaid
classDiagram
  class GameFlow { +Run() UniTask }
  class InFlow { +Run() UniTask }
  class CutsFlow { +Run() UniTask }
  class OutFlow { +Run() UniTask }
  class StartHandsFlow { +Run() UniTask }
  class CutExecutor {
    <<abstract>>
    +Exec() UniTask~bool~
  }
  class IJudge {
    <<interface>>
    +Success bool
  }
  class HighlightRecorder {
    +Save()
    +GetRecorded()
  }
  class EndingController { +Show() }

  GameFlow --> InFlow : チュートリアル
  GameFlow --> CutsFlow : カット
  GameFlow --> OutFlow : エンディング
  InFlow --> StartHandsFlow : 接続チュートリアル
  InFlow --> IJudge : お題の判定
  CutsFlow --> "5" CutExecutor : 順番に実行
  CutExecutor --> IJudge : お題の判定
  CutExecutor --> HighlightRecorder : 残す
  OutFlow --> HighlightRecorder : 取り出す
  OutFlow --> EndingController : 流す
```

コードは各種こんな

::::details GameFlow.cs
```cs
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
```
UniTaskってすごいすぎる。シンプルですね～。

:::details loop
このゲームのゲームループは、エンディングまでいったら終了で、Rボタンでシーンリロードと言う構成です。同一シーンによるゲームループなどは存在しません。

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

にもかかわらずなぜ`Loop()`があるのか。
これは単純にやれたらやりたいなーやれたらやるか〜〜と言う浅い考えでウジウジ作ってたからですね〜。やるならやるで覚悟決めて作りきる、やらないならやらないでシンプルにまとめる。の方が良かったです。

中途半端ダメ絶対。めっちゃ良くない。

---

#### Q. そもそもシーンリロードじゃダメなんですか？
A. シーンロードにはスパイクが発生する→エンジニアのロマンが詰まっている

とはいえいいことばかりではなくて、シーンリロードによるオブジェクト類の強引な初期化が手動リロードにはありません。シーンリロードの方が絶対確実だしシンプルなのだな。
途中から同一シーンループを追加するコストは非常に重くのしかかるし、人形がゲームが終わったら倒れ込んで、次のプレイヤーで倒れた人形が再び立ち上がる〜と言う構造が非常に美しく...！みたいなことをしてたらこうなってしまった。次は明確に作ります。
:::

::::

:::details InFlow.cs
ここら辺にゲームに制御をえいやっと乗せてるので、一番やかましい。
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
---
思想、思想を喋りたいんだ、、が、時間がない；；

/*

---

ここんとこを奇麗にしようと思ったらそれこそmrubyとかluaのスクリプト言語記述にするとか、がっつり仕様策定してプロパティで観れるけど、出来るのはコレっ！って指定する感じなんかなぁ。ソフトウェアのあるべき姿で別にそこまで悪くもないけど、バグらせやすい箇所だしエンジニア依存が激しく、そこは難しいな～と思う。

自分は極力参照や役割を下へ下へと切ってゆき、最上位から1, 2段落ちたあたりのスクリプトで柔軟かつ完全に制御を取り仕切る。という考え方がどうやら根底にあるらしい。

ただそこにInputの最適化やゲームループとデバックループのランタイムみたいな話が生えてきて、そこの関係性をどう取り仕切るかがまだうまくできてない感じだなぁ。そもそも想定を切り切れていない/把握しきれない。
*/

:::

<!-- --- -->

<!-- `_audio.PlayPlayingBgm();`が二か所ある～...音系の制御、悩んだけどうまくまとまってないんだよな。-->

## カットの制御

![Work in Progress: Please excuse our delays](/images/puppet-wip.gif)

## XRの制御
前回、[SketchKnights](https://note.com/mofurune/n/ncc7e92b1cd70)の時にXRシミュレーターが動かない、起動が遅い、操作性がイマイチなど色々辛みを感じていました。よって今回は非XR状態でもデバックできるようXR自体を制御することとしました。

### XrInitFlow
実は前述のフローの手前に、XRの起動とハンドトラッキングの手を取得するためのフローが存在します。

```mermaid
classDiagram
  class GameFlow { +Run() UniTask }
  class XrInitFlow { +Run() UniTask }
  class InFlow { +Run() UniTask }
  class CutsFlow { +Run() UniTask }
  class OutFlow { +Run() UniTask }
  class StartHandsFlow { +Run() UniTask }
  class CutExecutor {
    <<abstract>>
    +Exec() UniTask~bool~
  }
  class IJudge {
    <<interface>>
    +Success bool
  }
  class HighlightRecorder {
    +Save()
    +GetRecorded()
  }
  class EndingController { +Show() }

  GameFlow --> XrInitFlow : 最初に1回だけ
  GameFlow --> InFlow : チュートリアル
  GameFlow --> CutsFlow : カット
  GameFlow --> OutFlow : エンディング
  InFlow --> StartHandsFlow : 接続チュートリアル
  InFlow --> IJudge : お題の判定
  CutsFlow --> "5" CutExecutor : 順番に実行
  CutExecutor --> IJudge : お題の判定
  CutExecutor --> HighlightRecorder : 残す
  OutFlow --> HighlightRecorder : 取り出す
  OutFlow --> EndingController : 流す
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

#### XrProvider
実際の起動部分はこちら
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

AIさんと悪戦苦闘しながら設定をこねくり回していたら成功しました。

---

今思うとココこそVContainerの依存解決すべきだろ感がすごいんですが、XrProviderを独立させて作って満足しちゃってますね。まぁ比較的使いまわしができそうなのはいいけど。

:::details 手動起動
#### 手動起動

1. `Project Settings > XR Plug-in Management>💻>Initialize XR on Startup`をオフに。

![XR Plug-in ManagementのPC側で、Initialize XR on Startupのチェックを外した状態](/images/puppet-xr-setting.png)

2. 以下を実行
```cs
await XRGeneralSettings.Instance.Manager.InitializeLoader(); // XRの準備
XRGeneralSettings.Instance.Manager.StartSubsystems(); // 動かし始める
```

:::

## NonXrHandSource
XRが起動しない場合、ハンドシミュレーター用の手がないので、何にも動かせません。それの対策として自前で手のオブジェクトを用意、そのモデルから位置を取れるよう整備しました。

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
*ここでは、テストしやすいように同じ値が入れてあります*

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

クラス図だとこんな感じですね

```mermaid
classDiagram
  direction LR
  class IRawTransformsSource {
    <<interface>>
    +Get() UniTask~HandTrackingData~
  }
  class XrHandSource
  class NonXrHandSource
  class HandTrackingData {
    +finger : Transform[5, 3]
    +range : float[5, 3, 2]
  }
  class HandsInputProcessor { +Tick() }

  IRawTransformsSource <|.. XrHandSource : ハンドトラッキングの手
  IRawTransformsSource <|.. NonXrHandSource : 自前の手
  IRawTransformsSource --> HandTrackingData : 渡す
  HandsInputProcessor --> HandTrackingData : 毎フレーム読む
```

<!--# 開発用機能-->
<!--// 挫折、追記できたらします...-->

# Tools
本ゲームでは、展示における効率/安定化を図るためにいくつかのスクリプト群を整備しました。

全部正常に起動してる時の構成としてはこんな感じ。

```mermaid
flowchart LR
  Player([体験者]) -->|手の動き| Game
  subgraph Quest["Quest"]
    Game["MakeWithPuppet.apk<br>ゲーム本体"]
  end
  subgraph PC["Windows PC"]
    Mirror["mirror.ps1<br>体験者の視点"]
    subgraph Browser["ブラウザ"]
      Stage["stage.html<br>番組の映像と操作パネル"]
    end
  end
  Quest ==>|"画面の映像<br>（scrcpy）"| Mirror
  Game <==>|"映像と操作<br>（WebSocket）"| Stage
  Mirror -->|見る| Audience([見ている人])
  Stage -->|見る| Audience
  Stage <-->|"言語の切り替え<br>リロード"| Staff([展示スタッフ])

  style Quest fill:#6e82ff1a,stroke:#9370db
  style PC fill:#ffa0322e,stroke:#9370db
  style Browser fill:none,stroke:#9370db
```

実際にQuestで遊ぶためのアプリと、それを外から眺めるユーザー向けに実際の目線のミラーリング、劇として配信されている様子の2画面をPC側で移すわけですね。

![展示の様子。左のモニターに体験者の視点、右の小さい画面に番組の映像が映っている](/images/puppet-onair-booth.jpg)
*左が体験者の視点、右が番組の映像*

## MakeWithPuppet.apk
実際のゲームの実行ファイル！このファイル自体は普通のUnityのビルドファイルです。なので、以下のような一般的な手段でも入れて実行することができます。
https://qiita.com/mofurune/items/34601bcff58e491d8d55

でもまぁめんどくさいしQuestのUIがよく変わって辛いよねってことで、インストール/起動用のスクリプトが用意してあります

:::details install.ps1
```ps1
function Install-App([switch]$Force) {
    $apk = Get-ChildItem (Join-Path $PSScriptRoot '..') -Filter '*.apk' | Select-Object -First 1
    if (-not $apk) { throw "apk が見つかりません: $(Join-Path $PSScriptRoot '..')" }
    Wait-Device

    if (-not $Force) {
        # Quest に入っている apk とハッシュを比べる
        $remotePath = & $Adb shell pm path $Package 2>$null | Select-Object -First 1
        if ($remotePath -like 'package:*') {
            $remoteHash = ((& $Adb shell sha256sum ($remotePath -replace '^package:', '').Trim()) -split '\s+')[0]
            $localHash = (Get-FileHash $apk.FullName -Algorithm SHA256).Hash
            if ($remoteHash -ieq $localHash) {
                Write-Host '[install] このビルドが入っています'
                return
            }
            Write-Host '[install] 入っている版がこのビルドと違うので入れ直します'
        }
        else {
            Write-Host '[install] アプリが入っていないので入れます'
        }
    }

    Write-Host "[install] $($apk.Name) を入れています…"
    & $Adb install -r $apk.FullName
    if ($LASTEXITCODE -ne 0) { throw '[install] 失敗しました' }
    Write-Host '[install] 入れました'
}
```
:::

:::details launch.ps1
```ps1
function Start-App([switch]$Restart) {
    Wait-Device
    if (-not $Restart) {
        & $Adb shell pidof $Package *> $null
        if ($LASTEXITCODE -eq 0) {
            Write-Host '[launch] アプリは動いています'
            return
        }
    }
    $out = & $Adb shell am start -S -n "$Package/$Activity" 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0 -or $out -match 'Error') { throw "[launch] 起動できませんでした`n$out" }
    Write-Host '[launch] アプリを起動しました'
}
```
:::

(ちょっと日本語がAI Slop感ある...恥ずかし)

### adb

これらには、adb(Android devlopment bridge)というライブラリを使用しています。
https://developer.android.com/tools/adb

こいつを使えばファイルをいじいじしたりやりたい放題なんだぜ！しゅごい！
これ自体はscrcpy(後述)の中に存在するものを使用しています

## mirror.ps1
ミラーリングの基礎としては、scrcpyという、androidの画面を引っ張ってくるライブラリを使用しています。

https://github.com/Genymobile/scrcpy

デフォルトでも結構いい感じだったんですが、視野の問題で手元が見切れてアテンドが難しいという難題が生まれました。
Questのカメラはこういう2枚なので16:9で取ろうとすると狭くなっちゃうんですね。

![プレイヤーの視野は左目と右目を合わせたもの。左目だけを使い、傾きを直して16:9に切り抜くと、両手とも枠の外に出て映らない](/images/puppet-mirror-eyes.png)
*模式図です*

よって、2つscrcpyを立ち上げ、いい感じに繋ぎ合わせて、それらを1つの自前のアプリとして構築しています。

![左目の左側と右目の右側を切り出し、傾きを直して横に並べると、両手とも映る](/images/puppet-mirror-join.png)

よく見ると切れ目があるのですな。

![つなぎ目の拡大。左右の目で見え方が違うので、少しずれる](/images/puppet-mirror-seam.png)

### ライフサイクル
0.5秒ごとに状態を確認しがなら進めてます。

```mermaid
flowchart TD
    Open(["開く"]) --> Ask["adb で Quest の画面の状態を聞く"]
    Ask --> Awake{"画面が<br>ついている？"}
    Awake -- "はい" --> RunA{"scrcpy を<br>動かしている？"}
    Awake -- "いいえ<br>（返事がないときも）" --> RunB{"scrcpy を<br>動かしている？"}
    RunA -- "いいえ" --> Kill["Quest に残ったサーバーを止める"]
    Kill --> Launch["タイルを全部同時に起動"]
    Launch -. "ウィンドウが<br>全部出たら" .-> Show["まとめて見せる"]
    RunB -- "はい" --> StopAll["全部止める<br>「Quest を待っています」"]
    RunA -- "はい" --> Wait["0.5 秒待つ"]
    RunB -- "いいえ" --> Wait
    Launch --> Wait
    StopAll --> Wait
    Wait --> Ask
    Ended(["scrcpy が 1 つでも終わった / R キー"]) --> StopAll

    Close(["閉じる"]) --> Cleanup["Quest 側のサーバーを止め<br>Job Object を閉じる"]
```
Quest、スリープとか人感センサーで画面オフとかいろんな状態があって複雑なので、そこに厳密に追従しにいくよりかはポーリングで明確についてる時だけアクティブにする仕組みとしました。


### 正式なAPI
あとから知ったんですがこういうのあるんですね。パフォーマンス次第ですが、使えるならこっちのほうが良いと思います。

## stage.html

htmlです。普通の。Webサイト作るやつ。

:::details stage.html
```html
<!doctype html>
<!--
  ステージカメラの表示ページ。ブラウザでこのファイルを直接開く（アプリの StageStreamServer と WebSocket でつなぐ）。
  ステージカメラを全画面で表示し、マウスを動かすと操作パネルが出る（3 秒動かさないと、マウスカーソルと一緒に消える）。キー操作はアプリ本体と同じ。
    1: 日本語 / 2: English / 3: 細い人形 / 4: 今の桃太郎 / R: リロード / F かダブルクリック: 全画面の切り替え（Esc でも抜ける）
  接続先は ?server=ws://127.0.0.1:8080/ws で変えられる（省略時はこの値）。
  Quest のときは先に adb forward tcp:8080 tcp:8080 しておく（展示では ../onair.cmd がやる）。
-->
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MakeWithPuppet Stage</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #stage { width: 100%; height: 100%; display: block; }
  #panel { position: fixed; top: 12px; right: 12px; display: flex; gap: 8px; opacity: 0; transition: opacity .2s; pointer-events: none; }
  body.active #panel { opacity: 1; pointer-events: auto; }
  body:not(.active) { cursor: none; }
  #panel button { font: 16px sans-serif; padding: 8px 14px; border: 0; border-radius: 6px; background: rgba(255, 255, 255, .85); cursor: pointer; }
  #status { position: fixed; left: 12px; bottom: 12px; color: #888; font: 14px sans-serif; }
</style>
</head>
<body>
<canvas id="stage"></canvas>
<div id="panel">
  <button data-action="ja">日本語 (1)</button>
  <button data-action="en">English (2)</button>
  <button data-action="puppet0">細い人形 (3)</button>
  <button data-action="puppet1">今の桃太郎 (4)</button>
  <!-- <button data-action="restart">リスタート</button> 一時停止中 -->
  <button data-action="reload">リロード (R)</button>
  <button id="fullscreen">全画面 (F)</button>
</div>
<div id="status">接続待ち…</div>
<script>
const server = new URLSearchParams(location.search).get("server") || "ws://127.0.0.1:8080/ws";
const canvas = document.getElementById("stage");
const ctx = canvas.getContext("2d");
const status = document.getElementById("status");
let ws = null;

// 受け取り → 画像に変換 → 描く、の各段で「最新の 1 つ」だけを持つ。追いつかない段では古いものを捨てる
let received = null;  // 受け取って、まだ画像にしていないコマ (Blob)
let decoding = false;
let decoded = null;   // 画像にし終えて、次の画面更新で描くコマ (ImageBitmap)
let shown = null;     // 表示中のコマ（画面サイズが変わったときに描き直す用）

async function decodeLatest() {
  if (decoding) return;
  decoding = true;
  // received には常に最新の 1 つしか入らない。変換中に新しいコマが届いていたら、それを続けて変換する
  // （1 回で抜けると、配信が止まったときに最後のコマが描かれずに残る）
  while (received) {
    const blob = received;
    received = null;
    try {
      const bitmap = await createImageBitmap(blob);
      if (decoded) decoded.close(); // 描く前に次のコマができたら、古い方は捨てる
      decoded = bitmap;
    } catch (e) {
      console.warn("画像にできないコマを飛ばしました", e);
    }
  }
  decoding = false;
}

// 描くのはこのループだけ。画面の更新ごとに、新しいコマか画面サイズの変化があれば描く
function frame() {
  if (decoded) {
    if (shown) shown.close();
    shown = decoded;
    decoded = null;
    draw(shown);
  } else if (layout === null && shown) {
    draw(shown);
  }
  requestAnimationFrame(frame);
}

// 描く位置と大きさ。画面か画像の大きさが変わったときだけ計算し直す（null で計算し直し）
let layout = null;

function updateLayout(bitmap) {
  const w = Math.round(canvas.clientWidth * devicePixelRatio);
  const h = Math.round(canvas.clientHeight * devicePixelRatio);
  canvas.width = w;   // 大きさを設定し直すとキャンバスは消去される
  canvas.height = h;
  // テレビ（プレイヤーから見た向き）に合わせて左右反転する
  ctx.setTransform(-1, 0, 0, 1, w, 0);
  const scale = Math.min(w / bitmap.width, h / bitmap.height);
  const dw = bitmap.width * scale;
  const dh = bitmap.height * scale;
  layout = { bw: bitmap.width, bh: bitmap.height, x: (w - dw) / 2, y: (h - dh) / 2, dw, dh };
}

// 縦横比を保って画面いっぱいに描く。毎コマ同じ場所に上書きするだけ
function draw(bitmap) {
  if (!layout || layout.bw !== bitmap.width || layout.bh !== bitmap.height) updateLayout(bitmap);
  ctx.drawImage(bitmap, layout.x, layout.y, layout.dw, layout.dh);
}
window.addEventListener("resize", () => { layout = null; });

// アプリから JPEG が届くたびに画像にする。切断・再起動されても 1 秒後につなぎ直す
function connect() {
  ws = new WebSocket(server);
  ws.binaryType = "blob";
  ws.onopen = () => { status.textContent = ""; };
  ws.onmessage = e => {
    received = e.data;
    decodeLatest();
  };
  ws.onclose = () => {
    status.textContent = "接続待ち…";
    setTimeout(connect, 1000);
  };
}

const confirms = { reload: "シーンをリロードしますか？" };
function send(action) {
  if (confirms[action] && !confirm(confirms[action])) return;
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(action);
  else status.textContent = "未接続のため送れませんでした";
}

document.querySelectorAll("#panel button[data-action]").forEach(b => b.addEventListener("click", () => send(b.dataset.action)));

// 操作パネルはマウスを動かしたときだけ出し、3 秒動かさなければマウスカーソルと一緒に消す（全画面で出っぱなしにならないように）。
// パネルの上にいるあいだは消さない
const panel = document.getElementById("panel");
let idle = null;
document.addEventListener("mousemove", () => {
  document.body.classList.add("active");
  clearTimeout(idle);
  if (!panel.matches(":hover")) idle = setTimeout(() => document.body.classList.remove("active"), 3000);
});
document.documentElement.addEventListener("mouseleave", () => document.body.classList.remove("active"));

// 全画面の切り替えはページの中だけで済ませる（アプリには送らない）
const fullscreenButton = document.getElementById("fullscreen");
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen().catch(e => console.warn("全画面にできませんでした", e));
}
fullscreenButton.addEventListener("click", toggleFullscreen);
// ミラーと同じく、ダブルクリックでも切り替える
canvas.addEventListener("dblclick", toggleFullscreen);
document.addEventListener("fullscreenchange", () => {
  fullscreenButton.textContent = document.fullscreenElement ? "全画面を終了 (F)" : "全画面 (F)";
});

document.addEventListener("keydown", e => {
  if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.altKey && !e.metaKey) toggleFullscreen();
  else if (e.key === "1") send("ja");
  else if (e.key === "2") send("en");
  else if (e.key === "3") send("puppet0");
  else if (e.key === "4") send("puppet1");
  else if (e.key.toLowerCase() === "r" && !e.ctrlKey && !e.altKey && !e.metaKey) send("reload");
});

connect();
requestAnimationFrame(frame);
</script>
</body>
</html>
```
:::

ダブルクリックすれば、各種ブラウザで開くことができます。(一応推奨はEdge

### WebSocket
でこのHTMLでどうやって配信を受け取るのかというと、アプリからの通信を受け取っています。

```mermaid
flowchart LR
  subgraph Quest["Quest"]
    subgraph Apk["MakeWithPuppet.apk"]
      Cam["ステージカメラ"] --> Srv["WebSocketサーバー<br>ポート8080"]
    end
  end
  subgraph PC["Windows PC"]
    Fwd["adb forward<br>127.0.0.1:8080"]
    subgraph Browser["ブラウザ"]
      Page["stage.html"]
    end
  end
  Srv <==>|"USB"| Fwd
  Fwd <==>|"WebSocket<br>映像と操作"| Page

  style Quest fill:#6e82ff1a,stroke:#9370db
  style PC fill:#ffa0322e,stroke:#9370db
  style Apk fill:none,stroke:#9370db
  style Browser fill:none,stroke:#9370db
```

そのために、アプリ内でサーバーを立てて、そこからWebSocket配信をしているのですね。

```cs
public void Start()
{
    // ポート8080の /ws で待つ。つながったら Serve が呼ばれる
    _listener = new WebSocketListener(_settings.StageStreamPort, "/ws", Serve);
    _listener.Start();
}
```

シーケンス図にしてみるとこんな感じ。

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

## onair.ps1

して、上記を一斉に実行するonair.ps1が存在します。

```mermaid
flowchart TD
  Start(["onair.ps1"]) --> Q1{"同じ版のアプリが<br>入っている？"}
  Q1 -->|いいえ| Install["install.ps1<br>apkを入れる"] --> Q2
  Q1 -->|はい| Q2{"KEEP_AWAKE=1？"}
  Q2 -->|はい| Prox["prox.ps1<br>近接センサーを止める"] --> Forward
  Q2 -->|いいえ| Forward["forward.ps1<br>USBの通り道を作る"]
  Forward --> Launch["launch.ps1<br>アプリを起動"]
  Launch --> Mirror["mirror.ps1<br>ミラーを開く"]
  Mirror --> Stage["stage.ps1<br>stage.htmlを開く"]
  Stage --> Done(["オンエア中"])
```

```
Builds/QuestKit/{ビルド日時}
├── MakeWithPappet.apk
├── onair.cmd
├── README.md
└── scripts
    ├── onair.ps1
    └── ...
```
onair.ps1を呼び出すためのonair.cmdとアプリ本体のapk, README.mdだけがルートにあるってわけなのです。


:::details README.md
せっかくなのでREADME全文も貼っておきます。
```md
同梱スクリプト群は全て　Windows　OS を前提としている。

# MakeWithPuppet 展示の使い方（Quest）

Quest 単体で動かし、展示 PC には次の 2 つを映す。

- **ミラー**：体験者の視点（scrcpy ＋ 独自のミラーアプリ）
- **ステージ**：ステージカメラの映像と操作パネル（`scripts/stage.html` を Edge で全画面表示）

Quest と PC はふつう USB で有線接続する。`scripts/config.ini` の `QUEST_IP` に Quest の IP アドレスを書けば、Wi-Fi でもつなげる（映像の安定性は Wi-Fi 次第）。

## 環境構築
### scrcpy のインストール

今回は scrcpy を映像の取り込みに使う。それを包んで、左目と右目の 2 視点の映像を 1 枚につなぐ独自のミラーアプリ（`scripts/mirror.ps1` と `scripts/mirror/`）で映す。
[scrcpy](https://github.com/Genymobile/scrcpy/releases) をダウンロード、 `C:\Tools\scrcpy` に展開する。別の場所に置くときは、`scripts/config.ini` の `SCRCPY_DIR` を書き換える。

### 開発者モード
1. Quest の開発者モードをオンにしておく
2. Quest を USB でつなぎ、ヘッドセット内の「USB デバッグを許可」で **「このコンピューターを常に許可」にチェックして** 許可する

## `onair.cmd`

下記をすべて実行する全部入りスクリプト。基本はこれをダブルクリックでok。

1. アプリを入れる（入っていないとき、またはこのフォルダの版と違うときだけ）
2. USB の通り道を作る
3. Quest でアプリを起動する
4. ミラーを開く
5. ステージを開く

## `scripts/*.ps1`

`onair.cmd` が順に呼んでいる個別の処理（PowerShell）。必要に応じて個別で実行可能。

| スクリプト | やること | 引数 |
|---|---|---|
| `install.ps1` | このフォルダの apk を Quest に入れる。入っていないとき、または入っている版と違うときだけ | `-Force`：必ず入れ直す |
| `forward.ps1` | USB の通り道を作る（PC の `127.0.0.1:8080` → Quest の中のアプリ） | なし |
| `launch.ps1` | Quest でアプリを起動する。動いていれば何もしない | `-Restart`：止めて起動し直す |
| `mirror.ps1` | ミラーを開く。開いていれば何もしない。ウィンドウの中身は `scripts/mirror/` の C#（入口は `MirrorForm.cs`） | なし |
| `stage.ps1` | Edge で `stage.html` を枠だけのウィンドウで開く。開いていれば何もしない | なし |
| `prox.ps1` | 近接センサーを止める（かぶっていなくても画面を止めない） | `-On`：元に戻す |

- **実行のしかた**：右クリック →「PowerShell で実行」。ダブルクリックだとメモ帳で開くだけなので注意。
- **引数を付けるとき**：コマンドプロンプトから実行する（例：`powershell -ExecutionPolicy Bypass -File scripts\launch.ps1 -Restart`）。
- `onair.ps1` は上の 6 つを順に呼ぶもので、`onair.cmd` の中身。`lib.ps1` は設定の読み込みなどの共通部分で、単体では使わない。
- `onair.cmd` だけ `.cmd` なのは、ダブルクリックで動かすため（`.cmd` に日本語を書くと cmd が読み違えるので、中身は `onair.ps1` を呼ぶだけ）。

## ミラーのウィンドウ

`mirror.ps1` が開く、体験者の視点を映すウィンドウ。仕組みと、切り出しの値の決め方は `scripts/mirror/README.md`。

- **操作**：ドラッグで移動。ダブルクリックか `F` / `F11` で全画面の切り替え、`Esc` で全画面をやめる。`Alt+F4` で閉じる。マウスを動かすと、右上に「つなぎ直す (R)」「全画面 (F)」のボタンが出る（3 秒動かさないと、マウスカーソルと一緒に消える）。
- **つなぎ直し**：Quest がつながって画面がついているあいだだけ映す。外れたりスリープに入ったりすると「Quest を待っています」になり、戻ると 1 秒ほどで映り直す。それでも映像が止まったままのときは `R` でつなぎ直す。体験者が外しているあいだも映しておきたいときは、`prox.ps1` で近接センサーを止める（止めないと、外してしばらくすると画面が消えて「待っています」になる）。

## `scripts/stage.html`

ステージカメラの映像と操作パネルを表示するページ。アプリとは `ws://127.0.0.1:8080/ws`（WebSocket）でつながり、映像を受け取って、操作を送る。
`stage.ps1` が Edge で開くが、ダブルクリックで普通のブラウザで開いても見られる。

- **つなぎ直し**：アプリを起動し直したり USB を挿し直したりしても、1 秒ごとに自動でつなぎ直す。つながるまでは左下に「接続待ち…」と出る。閉じる必要はない。
- **操作パネル**：マウスを動かすと右上に出る（日本語 / English / リロード。3 秒動かさないと、マウスカーソルと一緒に消える）。キーは `1` / `2` / `R`。リロードは確認が出る。
- **全画面の切り替え**：開いた直後はウィンドウで出る（位置と大きさは前に閉じたときのもの）。出したいモニターへドラッグして、ステージの上で `F` かダブルクリック（操作パネルの「全画面」でもよい）で全画面に入り、もう一度押すか `Esc` で抜ける。ブラウザの決まりで、ページは人がキーやクリックで操作しないと全画面になれないので、開くたびに 1 回 `F` を押す。
- **閉じる**：`Alt+F4` で閉じる。
- **接続先を変える**：URL の後ろに `?server=ws://…/ws` を付ける（ふつうは不要）。

## `scripts/config.ini`

`scripts/` の各スクリプトが読む設定。展示 PC に合わせて、メモ帳で「キー=値」を書き換える。値は英数字だけにする（`;` で始まる行はコメント）。
書き換えたら、関係するスクリプトを実行し直すと反映される。

### `[connection]`

| 設定 | 内容 |
|---|---|
| `SCRCPY_DIR` | scrcpy を展開したフォルダ |
| `QUEST_IP` | Quest の IP アドレス。書くと Wi-Fi でつなぐ（空なら USB）。Quest を再起動したあとは、一度 USB でつないでから実行すると、自動で Wi-Fi の待ち受けを有効にしてつなぎ直す |
| `PORT` | 配信のポート。アプリの設定と合わせる（ふつうは `8080` のまま） |

### `[quest]`

| 設定 | 内容 |
|---|---|
| `KEEP_AWAKE` | `1` にすると、かぶっていなくても Quest の画面を止めない（近接センサーを止める）。Quest を再起動すると戻るよ。 |

### `[mirror]`

| 設定 | 内容 |
|---|---|
| `MIRROR_MODE` | `pair`（左目の左側と右目の右側をつないで 1 枚にする）か `single`（左目だけ） |
| `MIRROR_FPS` / `MIRROR_BITRATE` | 画質。フレームレートの上限と、映像のビットレート（`pair` では左右それぞれにかかる） |

### `[mirror.crop]`

Quest 3 は両目の映像が横に並び、目ごとに逆向きに傾いているので、目ごとに回転（度、時計回り）と切り出し（`幅:高さ:左:上`、Quest の画面のピクセル）を合わせる。値は Quest 3 で測ったもの。

| 設定 | 内容 |
|---|---|
| `MIRROR_LEFT_ANGLE` / `MIRROR_LEFT_CROP` | `pair` の左目 |
| `MIRROR_RIGHT_ANGLE` / `MIRROR_RIGHT_CROP` | `pair` の右目。高さは左目とそろえる |
| `MIRROR_SINGLE_ANGLE` / `MIRROR_SINGLE_CROP` | `single` の片目（左目の真ん中を 16:9 で取る） |

ミラーの映り方を調整するときは、ミラーのウィンドウを閉じて `config.ini` を書き換え、`scripts/mirror.ps1` を実行し直すのがイイらしいです。
```
:::

## 思想
次のことを強く意識していて、
- 展示に則し軽量で、堅牢である
- 誰でも手軽に扱える

結果として次のような仕上がりになっています。
- ローカル完結
- ワンクリックで実行可能
- 各アプリが単体で動作可能で、実行タイミングを問わない

ローカル完結で手軽にできつつ、全然動かん！みたいな事態もほぼほぼ回避できていて、結構お気に入りいり。
あとWebSocketで通信するのは自分にとって結構革命で。今回のようにミラーリングや運営操作はもちろん、協力プレイとかかなり夢が広がる気がしています。

---

おまけ
:::details Q. 重くないんすか？
A. 重いです！が、頑張ってます。

scrcpyへの共有と、サーバー自体は大したことないですが配信へ流すための画像処理をしてるんで、ランタイムの負荷が普通にあります...が、結構頑張って最適化していて、自分の環境(数年落ちのQuest2)で、99%72fps出るようにしてあります。

一応配信側のfpsや解像度が若干犠牲になってて、比べるとわかる、かも。

![ゲーム内（72fps）と配信（15fps）で、同じ動きを並べた比較](/images/puppet-stream-fps.gif)

---

得られた展示体験は相当なもので、マジでダブルクリックすると数秒で全部開きます。が、かかった労力もそこそこのもので、その数日があれば機能実装できた気もするんですが、まぁそれは企画からだからなぁ。難しいところ。
:::

:::details Quest XRはいいぞ
Good
- (最適化前提だけど、)30fpsに妥協すればもうちょっとすごいのも動きそう
- PCのスペックに依存しない。
- インストールすれば単体で動作可能。手軽に友達に遊んでもらおう。

Bad
- デバックが死ぬほどめんどくさい(PC XRもある程度同様？)
- スペックの限界がある

---

なお、最近WebXRがいい感じらしいので、次があればそっちで作りたい。

:::

## 配布形式
こんな感じのGitHubのReleaseで配布しています(チーム内専用)

![GitHubのリリースページ。PCXRのzip、Questのapk、QuestKitのzipが添付されている](/images/puppet-release.png)

ここまでは特にXRKitの内容について説明しましたが、フォールバックとして、PCXR、通常のapkもビルド出せるようにしてあります。

### PCXRの構成
exeを始めとしたUnityの出力+README.md, scripts/stage.html。こっちはずいぶんとシンプル。

```
Builds/PCXR/{ビルド日時}
├── MakeWithPappet.exe          # これをダブルクリックで起動
├── README.md                   # PCXR固有のREADME.md
├── scripts
│   └── stage.html              # 番組の映像と操作パネル
└── ...                         # その他Unityの出力するdllなど
```

### Bundle
で、これらをよしなにビルド&リリースするための仕組みとして、Bundleというものがあります。
イメージはこんな感じ。

```mermaid
flowchart LR
  subgraph Src["Tools/Bundle"]
    Q["Quest"]
    P["PCXR"]
    C["Common"]
  end
  Unity["Unityのビルド"]
  subgraph OutQ["Builds/QuestKit/{ビルド日時}"]
    QB["apk ＋ onair.cmd<br>README.md ＋ scripts"]
  end
  subgraph OutP["Builds/PCXR/{ビルド日時}"]
    PB["exe一式<br>README.md ＋ scripts"]
  end
  Q --> QB
  C --> QB
  Unity -->|apk| QB
  Unity -->|exe| PB
  C --> PB
  P --> PB
```

Bundleの中にQuest専用とPCXR専用、そして両社共有のCommonフォルダがそれぞれあり、ビルドと組み合わせて配布する形式です。

最終的なフォルダの全体像はこちら。

```
Tools
├── Bundle              # ビルドに同梱するもの
│   ├── Common          # 全部のビルドに入れる
│   │   └── scripts
│   │       └── stage.html
│   ├── Quest           # Questのビルドに入れる
│   │   ├── README.md
│   │   ├── onair.cmd
│   │   └── scripts
│   │       ├── config.ini
│   │       ├── forward.ps1
│   │       ├── install.ps1
│   │       ├── launch.ps1
│   │       ├── lib.ps1
│   │       ├── mirror.ps1
│   │       ├── onair.ps1
│   │       ├── prox.ps1
│   │       ├── stage.ps1
│   │       └── mirror
│   │           ├── README.md
│   │           ├── ChildJob.cs
│   │           ├── MirrorForm.cs
│   │           ├── MirrorStage.cs
│   │           ├── MirrorTile.cs
│   │           ├── MirrorToolbar.cs
│   │           └── ScrcpyRunner.cs
│   └── PCXR            # PCXRのビルドに入れる
│       └── README.md
├── build.ps1           # コマンドからビルドする
└── logcat.ps1          # Questのログを見る
```

ほとんどQuestのscriptsですが、、構成としてはまぁうまくまとめられたかな。

#### BuildScript.cs
で、上記のBundle含めビルド実行をするためのスクリプトがC#側に存在します。

:::details BuildScript.cs
```cs BuildScript.cs
private const string BuildsRoot = "Builds";
// ビルドに同梱するもの。Common/ は全ビルドに、{Quest|PCXR}/ はそのビルドにだけコピーする
private const string BundleRoot = "Tools/Bundle";

private static void Build(string name, BuildTargetGroup group, BuildTarget target, string extension, BuildOptions options = BuildOptions.None)
{
    if (EditorUserBuildSettings.activeBuildTarget != target)
    {
        EditorUserBuildSettings.SwitchActiveBuildTarget(group, target);
    }
    if (target == BuildTarget.Android)
    {
        EditorUserBuildSettings.buildAppBundle = false;
    }

    var dir = Path.Combine(BuildsRoot, name, DateTime.Now.ToString("yyyyMMddHHmm"));
    var playerOptions = new BuildPlayerOptions
    {
        scenes = EditorBuildSettings.scenes.Where(s => s.enabled).Select(s => s.path).ToArray(),
        locationPathName = Path.Combine(dir, PlayerSettings.productName + extension),
        target = target,
        targetGroup = group,
        options = options,
    };

    var summary = BuildPipeline.BuildPlayer(playerOptions).summary;
    if (summary.result != BuildResult.Succeeded)
    {
        // batchmode では例外で終了コード 1 になる
        throw new Exception($"[BuildScript] {name} ビルド失敗: {summary.result} (errors: {summary.totalErrors})");
    }
    CopyDirectory(Path.Combine(BundleRoot, "Common"), dir);
    CopyDirectory(Path.Combine(BundleRoot, name), dir);
    Debug.Log($"[BuildScript] {name} ビルド成功: {playerOptions.locationPathName} ({summary.totalTime:mm\\:ss})");
}

private static void CopyDirectory(string from, string to)
{
    if (!Directory.Exists(from)) return;
    foreach (var file in Directory.GetFiles(from, "*", SearchOption.AllDirectories))
    {
        var dest = Path.Combine(to, file.Substring(from.Length).TrimStart('/', '\\'));
        Directory.CreateDirectory(Path.GetDirectoryName(dest));
        File.Copy(file, dest, true);
    }
}
```
:::

この子をBundle/build.ps1から呼ぶ。という形式ですね。

```ps1 build.ps1
$method = @{ PCXR = 'BuildScript.BuildPCXR'; Quest = 'BuildScript.BuildQuest'; All = 'BuildScript.BuildAll' }[$Target]
$unityArgs = @('-batchmode', '-quit', '-projectPath', "`"$ProjectPath`"", '-executeMethod', $method, '-logFile', "`"$log`"")
if ($Target -eq 'PCXR') { $unityArgs += @('-buildTarget', 'Win64') }
if ($Target -eq 'Quest') { $unityArgs += @('-buildTarget', 'Android') }

$proc = Start-Process -FilePath $unity -ArgumentList $unityArgs -Wait -PassThru -NoNewWindow
```

こんな感じで色々指定して実行してます。

# おわりに
:::details おわりのはじまり
大遅刻してしまい誠に申し訳ございません。本当にごめんなさい...

ラグドール部分+aぐらいで出そうと思ってたんですが、ハッカソン前後で自分をうまく時間取れず。。ならもういっそ書けるだけ書くかってことでいっぱいかいてみました。でも終わってない！いっぱいっていうほどいっぱいではない！でもさすがにもう年が変わってまう！！！ってことで公開しました。

でも全然書ききれてないんだナァ。時間があれば、、書き足します。
:::

ここまでお読みいただきありがとうございました。いかがでしたでしょうか。XR×ハンドトラッキング×ラグドールというニッチゲームなので、興味をもって開いてくださった方が少しでも楽しめるよう意識して書いてみました。最後のほうは結局図とコードまみれになっちゃったけど...最近のAIはすごくて助かりますね。

---

Iwaken Lab. アドベントカレンダー、16日は[さくたまさんの記事](https://zenn.dev/sakutama_11/articles/effef7db8e2fd3)、18日は[ゆづすけさんの記事](https://note.com/yudzusuke_/n/n2515ff88e7ed)です。ほかの記事もぜひご覧ください！

▽ Iwaken Lab. Advent Calendar 2026　▽
https://qiita.com/advent-calendar/2026/iwakenlab
